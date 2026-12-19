import { CustomerListQuery } from './dto/customer-list-query';
import { searchPattern } from '../common/list-query';
import { CheckContactDto } from './dto/check-contact.dto';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Customer } from './entities/customer.entity';
import { Gender } from '../common/enums/gender.enum';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
  ) {}

  async checkContact(dto: CheckContactDto, repo = this.customerRepository) {
    const email = dto.email?.trim();
    const phone = dto.phone?.replace(/[^0-9]/g, '');
    if (!email && !phone) return {};

    const matches = repo
      .createQueryBuilder('c')
      .select(['c.customerCode', 'c.firstName', 'c.lastName'])
      .where('c.centerId = :centerId', { centerId: dto.centerId })
      .orderBy('c.id', 'ASC');
    if (dto.excludeId) matches.andWhere('c.id <> :id', { id: dto.excludeId });

    const [byEmail, byPhone] = await Promise.all([
      email
        ? matches
            .clone()
            .andWhere('lower(trim(c.email)) = lower(:email)', { email })
            .getOne()
        : null,
      phone
        ? matches
            .clone()
            .andWhere("regexp_replace(c.phone, '[^0-9]', '', 'g') = :phone", {
              phone,
            })
            .getOne()
        : null,
    ]);
    return { email: byEmail ?? undefined, phone: byPhone ?? undefined };
  }

  // Serialize customer writes across API replicas, including customerCode allocation.
  private write<T>(action: (repo: Repository<Customer>) => Promise<T>) {
    return this.customerRepository.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        await manager.query(
          "SELECT pg_advisory_xact_lock(hashtext('repairhub.customers.write'))",
        );
        return action(manager.getRepository(Customer));
      },
    );
  }

  private async assertAvailable(
    repo: Repository<Customer>,
    dto: CheckContactDto,
  ) {
    const conflicts = await this.checkContact(dto, repo);
    const messages: string[] = [];
    for (const field of ['email', 'phone'] as const) {
      const match = conflicts[field];
      if (match)
        messages.push(
          `${field === 'email' ? 'Email' : 'Phone'} already belongs to ${match.firstName} ${match.lastName} (${match.customerCode}).`,
        );
    }
    if (messages.length)
      throw new ConflictException({
        statusCode: 409,
        message: messages.join(' '),
        conflicts,
      });
  }

  async create(createCustomerDto: CreateCustomerDto) {
    return this.write(async (repo) => {
      await this.assertAvailable(repo, createCustomerDto);
      // Obtener el último customerCode
      const lastCustomer = await repo
        .createQueryBuilder('cu')
        .orderBy('cu.customerCode', 'DESC')
        .where('cu.customerCode LIKE :prefix', { prefix: 'CU%' })
        .getOne();

      let nextNumber = 1;
      if (lastCustomer && lastCustomer.customerCode) {
        const match = lastCustomer.customerCode.match(/CU(\d+)/);
        if (match) {
          nextNumber = parseInt(match[1], 10) + 1;
        }
      }
      const customerCode = `CU${nextNumber.toString().padStart(5, '0')}`;

      const customer = repo.create({
        ...createCustomerDto,
        gender:
          createCustomerDto.gender === 'Male' ? Gender.MALE : Gender.FEMALE,
        center: { id: createCustomerDto.centerId },
        store: { id: createCustomerDto.storeId },
        customerCode,
      });
      return repo.save(customer);
    });
  }

  async findAll() {
    return this.customerRepository.find({ relations: ['center', 'store'] });
  }

  async page({ page, limit = 25, search, type, sort }: CustomerListQuery) {
    const rows = this.customerRepository.createQueryBuilder('c');
    if (type === 'b2b' || type === 'b2c')
      rows.andWhere('c.b2b = :b2b', { b2b: type === 'b2b' });
    if (search?.trim()) {
      rows.andWhere(
        `(concat_ws(' ', c.firstName, c.lastName) ILIKE :term
        OR c.customerCode ILIKE :term OR c.email ILIKE :term
        OR c.phone ILIKE :term OR c.city ILIKE :term)`,
        { term: searchPattern(search) },
      );
    }
    if (sort === 'code') rows.orderBy('c.customerCode');
    else if (sort === 'city') rows.orderBy('c.city', 'ASC', 'NULLS FIRST');
    else rows.orderBy('c.firstName').addOrderBy('c.lastName');
    const [data, total] = await rows
      .addOrderBy('c.id')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { data, total, page, limit };
  }

  async findOne(id: number) {
    return this.customerRepository.findOne({
      where: { id },
      relations: ['center', 'store'],
    });
  }

  async update(id: number, updateCustomerDto: UpdateCustomerDto) {
    return this.write(async (repo) => {
      const current = await repo.findOneBy({ id });
      if (!current) throw new NotFoundException('Customer not found');
      const { centerId, email, phone } = updateCustomerDto;
      const moving = centerId !== undefined && centerId !== current.centerId;
      await this.assertAvailable(repo, {
        centerId: centerId ?? current.centerId,
        excludeId: id,
        email: moving && email === undefined ? current.email : email,
        phone: moving && phone === undefined ? current.phone : phone,
      });
      await repo.update(id, updateCustomerDto as Partial<Customer>);
      return repo.findOne({ where: { id }, relations: ['center', 'store'] });
    });
  }

  async remove(id: number) {
    await this.customerRepository.delete(id);
    return { deleted: true };
  }
}
