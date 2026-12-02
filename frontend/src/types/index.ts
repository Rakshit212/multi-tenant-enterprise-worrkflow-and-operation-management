export interface User {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  job_title?: string | null;
  avatar_url?: string | null;
  is_active: boolean;
  is_verified: boolean;
  is_super_admin: boolean;
  last_login_at?: string | null;
  created_at: string;
}

export interface OrgMembership {
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  role_name: string;
  role_display_name: string;
  permissions: string[];
  department?: string | null;
  job_title?: string | null;
  status: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: User;
  organizations: OrgMembership[];
  active_organization_id?: string | null;
  verification_token?: string | null;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  industry?: string | null;
  size?: string | null;
  website?: string | null;
  timezone: string;
  settings_json: Record<string, unknown>;
  is_active: boolean;
  created_at: string;
}

export interface RoleItem {
  id: string;
  name: string;
  display_name: string;
  description?: string | null;
  hierarchy_level: number;
}

export interface Employee {
  id: string;
  user_id: string;
  organization_id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  department?: string | null;
  job_title?: string | null;
  role_name: string;
  role_display_name: string;
  status: "active" | "inactive" | "invited";
  is_verified: boolean;
  joined_at: string;
  temporary_password?: string | null;
}

export interface ProjectMember {
  user_id: string;
  full_name: string;
  email: string;
  role_in_project: string;
  added_at: string;
}

export interface Project {
  id: string;
  organization_id: string;
  name: string;
  key: string;
  description?: string | null;
  status: "planning" | "active" | "on_hold" | "completed" | "archived";
  priority: "low" | "medium" | "high" | "critical";
  manager_id?: string | null;
  manager_name?: string | null;
  start_date?: string | null;
  deadline?: string | null;
  progress: number;
  task_count: number;
  completed_task_count: number;
  members: ProjectMember[];
  created_at: string;
  updated_at: string;
}

export interface TaskComment {
  id: string;
  task_id: string;
  author_id: string;
  author_name: string;
  content: string;
  created_at: string;
}

export interface TaskAttachment {
  id: string;
  task_id: string;
  uploaded_by: string;
  uploader_name: string;
  filename: string;
  content_type: string;
  file_size: number;
  created_at: string;
}

export interface TaskHistoryItem {
  id: string;
  task_id: string;
  changed_by: string;
  actor_name: string;
  field_name: string;
  old_value?: string | null;
  new_value?: string | null;
  created_at: string;
}

export interface Task {
  id: string;
  organization_id: string;
  project_id: string;
  project_name?: string | null;
  project_key?: string | null;
  title: string;
  description?: string | null;
  status: "todo" | "in_progress" | "in_review" | "done";
  priority: "low" | "medium" | "high" | "urgent";
  assignee_id?: string | null;
  assignee_name?: string | null;
  reporter_id: string;
  reporter_name?: string | null;
  due_date?: string | null;
  estimated_hours?: number | null;
  position: number;
  completed_at?: string | null;
  comment_count: number;
  attachment_count: number;
  created_at: string;
  updated_at: string;
}

export interface TaskDetail extends Task {
  comments: TaskComment[];
  attachments: TaskAttachment[];
  history: TaskHistoryItem[];
}

export interface TicketComment {
  id: string;
  ticket_id: string;
  author_id: string;
  author_name: string;
  content: string;
  is_internal: boolean;
  created_at: string;
}

export interface TicketHistoryItem {
  id: string;
  ticket_id: string;
  changed_by: string;
  actor_name: string;
  field_name: string;
  old_value?: string | null;
  new_value?: string | null;
  created_at: string;
}

export interface Ticket {
  id: string;
  organization_id: string;
  ticket_number: string;
  title: string;
  description?: string | null;
  category: "it" | "hr" | "facilities" | "access" | "billing" | "other";
  priority: "low" | "medium" | "high" | "critical";
  status: "open" | "in_progress" | "waiting" | "resolved" | "closed";
  requester_id: string;
  requester_name?: string | null;
  assignee_id?: string | null;
  assignee_name?: string | null;
  resolution_notes?: string | null;
  resolved_at?: string | null;
  comment_count: number;
  created_at: string;
  updated_at: string;
}

export interface TicketDetail extends Ticket {
  comments: TicketComment[];
  history: TicketHistoryItem[];
}

export interface ApprovalRequest {
  id: string;
  organization_id: string;
  request_type: "leave" | "expense";
  title: string;
  description?: string | null;
  requester_id: string;
  requester_name?: string | null;
  approver_id?: string | null;
  approver_name?: string | null;
  status: "pending" | "approved" | "rejected" | "cancelled";
  amount?: number | null;
  currency?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  rejection_reason?: string | null;
  decided_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: string;
  organization_id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  link?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  organization_id?: string | null;
  actor_id?: string | null;
  actor_name?: string | null;
  actor_email?: string | null;
  action: string;
  resource_type: string;
  resource_id?: string | null;
  details_json: Record<string, unknown>;
  ip_address?: string | null;
  created_at: string;
}

export interface DashboardAnalytics {
  total_employees: number;
  active_employees: number;
  total_projects: number;
  active_projects: number;
  total_tasks: number;
  completed_tasks: number;
  pending_tasks: number;
  overdue_tasks: number;
  open_tickets: number;
  pending_approvals: number;
  project_completion_rate: number;
  task_distribution: { name: string; value: number }[];
  ticket_distribution: { name: string; value: number }[];
  monthly_activity: {
    month: string;
    tasks_created: number;
    tasks_completed: number;
    tickets_opened: number;
  }[];
  employee_productivity: {
    user_id: string;
    full_name: string;
    assigned_tasks: number;
    completed_tasks: number;
    completion_rate: number;
  }[];
}
