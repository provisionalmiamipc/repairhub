import { INavData } from '@coreui/angular';
import { UserType, EmployeeType } from '../../shared/models/rbac.constants';

/**
 * Extended interface to support role-based visibility
 * Los roles permitidos son UserType | EmployeeType | null (para todos)
 */
interface NavItemWithRoles extends INavData {
  roles?: (UserType | EmployeeType)[] | null; // null = visible para todos
  children?: NavItemWithRoles[];
  // Custom flags for UI visibility rules
  hideForExpertNonCenterAdmin?: boolean;
}

export const navItems: NavItemWithRoles[] = [
  {
    name: 'Dashboard',
    url: '/dashboard',
    iconComponent: { name: 'cil-speedometer' },
    /*badge: {
      color: 'info',
      text: 'NEW'
    },*/
    roles: null // visible para todos
  },
  {
    title: true,
    name: 'Main',
    // Custom flag: hide this title for Expert employees who are NOT Center Admin
    roles: [UserType.USER, EmployeeType.ADMIN_STORE]
  },
  {
    name: 'Centers',
    url: '/centers',
    //iconComponent: { name: 'cil-institution' },
    icon: 'bi bi-bank',
    roles: [UserType.USER] // solo para super admin
  },
  {
    name: 'Stores',
    url: '/stores',
    iconComponent: { name: 'cilBuilding' },
    roles: [UserType.USER] // super admin y center admin (verificado por isCenterAdmin)
  },
  {
    name: 'Employees',
    url: '/employees',
    linkProps: { fragment: 'headings' },
    iconComponent: { name: 'cil-group' },
    roles: [UserType.USER, EmployeeType.ADMIN_STORE] // admin, center admin (verificado por isCenterAdmin), store admin
  },
  {
    name: 'Store',
    title: true
  },
  
  {
    name: 'Appointments',
    url: '/appointments',
    iconComponent: { name: 'cil-cursor' },
    roles: [UserType.USER, EmployeeType.ADMIN_STORE] // super admin y center admin (verificado por isCenterAdmin)
  },
  {
    name: 'Services Order',
    url: '/service-orders',
    iconComponent: { name: 'cil-notes' },
    roles: null // visible para todos
  },
  {
    name: 'Warranties',
    url: '/warranties',
    icon: 'bi bi-shield-check',
    roles: [UserType.USER, EmployeeType.ADMIN_STORE]
  },
  {
    name: 'Workshop Finance',
    url: '/finance',
    icon: 'bi bi-calculator',
    roles: [UserType.USER, EmployeeType.ADMIN_STORE, EmployeeType.ACCOUNTANT]
  },
  {
    name: 'Invoices',
    url: '/invoices',
    icon: 'bi bi-receipt',
    roles: [UserType.USER, EmployeeType.ADMIN_STORE, EmployeeType.ACCOUNTANT]
  },
  
  {
    name: 'Customers',
    iconComponent: { name: 'cil-star' },
    url: '/customers',
    roles: [UserType.USER, EmployeeType.ADMIN_STORE] // visible para todos
  },
  {
    name: 'Items',
    url: '/items',
    iconComponent: { name: 'cil-puzzle' },
    roles: [UserType.USER, EmployeeType.ADMIN_STORE] // visible para todos
  },
  {
    //name: 'Notifications',
    //url: '/notification',
    //iconComponent: { name: 'cil-bell' },
    //roles: null // visible para todos
  },  
  {
    title: true,
    name: 'Extras',
    roles: [UserType.USER]
  },
  {
    name: 'Config',
    url: '/login',    
    icon: 'bi bi-gear',
    roles: [UserType.USER], // solo para super admin
    children: [
      {
        name: 'Devices',
        url: '/devices',
        icon: 'nav-icon-bullet'
      },
      {
        name: 'Brands',
        url: '/device-brands',
        icon: 'nav-icon-bullet'
      },{
        name: 'Services Type ',
        url: '/service-types',
        icon: 'nav-icon-bullet'
      },

      
    ]
  },
  
];
