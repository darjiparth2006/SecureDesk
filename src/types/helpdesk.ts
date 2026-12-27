export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TicketStatus =
  | 'OPEN'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'PENDING'
  | 'WAITING'
  | 'RESOLVED'
  | 'CLOSED';
export type AssetType =
  | 'LAPTOP'
  | 'DESKTOP'
  | 'MONITOR'
  | 'NETWORK'
  | 'MOBILE'
  | 'SERVER'
  | 'PERIPHERAL';
export type WarrantyStatus = 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED';
export type AssetCondition = 'EXCELLENT' | 'GOOD' | 'FAIR' | 'NEEDS_REPAIR' | 'RETIRED';
export type ActivityAction =
  | 'TICKET_CREATED'
  | 'TICKET_ASSIGNED'
  | 'STATUS_CHANGED'
  | 'COMMENT_ADDED'
  | 'ASSET_REGISTERED'
  | 'ASSET_ASSIGNED'
  | 'USER_CREATED';

export interface TicketCommentItem {
  id: string;
  authorName: string;
  authorRole: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
}

export interface TicketItem {
  id: string;
  ticketNumber: string;
  subject: string;
  description: string;
  category: string;
  priority: TicketPriority;
  status: TicketStatus;
  requesterName: string;
  requesterEmail: string;
  department: string;
  assignedTechnician: string | null;
  linkedAssetTag: string | null;
  linkedAssetName: string | null;
  createdAt: string;
  updatedAt: string;
  comments: TicketCommentItem[];
}

export interface AssetItem {
  id: string;
  assetTag: string;
  serialNumber: string;
  deviceName: string;
  deviceType: AssetType;
  manufacturer: string;
  model: string;
  assignedEmployee: string | null;
  assignedEmployeeCode: string | null;
  department: string | null;
  purchaseDate: string;
  warrantyExpiresAt: string;
  warrantyStatus: WarrantyStatus;
  condition: AssetCondition;
}

export interface EmployeeItem {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  department: string;
  jobTitle: string;
  location: string;
  assignedAssetsCount: number;
  assignedAssetNames: string[];
  openTicketsCount: number;
}

export interface TechnicianItem {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  roleTitle: string;
  skills: string[];
  activeTickets: number;
  resolvedTickets: number;
  maxCapacity: number;
  avgResolutionHours: number;
}

export interface ActivityLogItem {
  id: string;
  actorName: string;
  actorRole: string;
  action: ActivityAction;
  summary: string;
  relatedRecordId: string;
  relatedRecordType: 'Ticket' | 'Asset' | 'Employee';
  createdAt: string;
}

export interface TicketTrendPoint {
  label: string;
  opened: number;
  resolved: number;
}

export interface ApiHealthResponse {
  status: string;
  service: string;
  environment: string;
  databaseConfigured: boolean;
  timestamp: string;
}

export interface DbHealthResponse {
  configured: boolean;
  connected: boolean;
  status: 'connected' | 'not_configured' | 'connection_error';
  provider: 'postgresql';
  orm: 'prisma';
  message: string;
  latencyMs?: number;
}
