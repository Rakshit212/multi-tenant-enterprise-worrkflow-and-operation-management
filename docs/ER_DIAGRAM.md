# Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ ORGANIZATION_MEMBERS : belongs_to
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : has
    ROLES ||--o{ ORGANIZATION_MEMBERS : assigned
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : included_in

    USERS ||--o{ REFRESH_TOKENS : owns
    ORGANIZATIONS ||--o{ PROJECTS : owns
    PROJECTS ||--o{ PROJECT_MEMBERS : has
    USERS ||--o{ PROJECT_MEMBERS : participates

    PROJECTS ||--o{ TASKS : contains
    ORGANIZATIONS ||--o{ TASKS : scopes
    TASKS ||--o{ TASK_COMMENTS : has
    TASKS ||--o{ TASK_ATTACHMENTS : has
    TASKS ||--o{ TASK_HISTORY : tracks

    ORGANIZATIONS ||--o{ TICKETS : scopes
    TICKETS ||--o{ TICKET_COMMENTS : has
    TICKETS ||--o{ TICKET_HISTORY : tracks

    ORGANIZATIONS ||--o{ APPROVAL_REQUESTS : scopes
    USERS ||--o{ APPROVAL_REQUESTS : requests

    ORGANIZATIONS ||--o{ NOTIFICATIONS : scopes
    USERS ||--o{ NOTIFICATIONS : receives

    ORGANIZATIONS ||--o{ AUDIT_LOGS : scopes
    USERS ||--o{ AUDIT_LOGS : triggers

    USERS {
        uuid id PK
        string email UK
        string full_name
        string hashed_password
        boolean is_active
        boolean is_verified
        boolean is_super_admin
        datetime created_at
    }

    ORGANIZATIONS {
        uuid id PK
        string name
        string slug UK
        string industry
        string size
        uuid owner_id FK
        boolean is_active
        datetime created_at
    }

    ORGANIZATION_MEMBERS {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        uuid role_id FK
        string department
        string status
        datetime joined_at
    }

    PROJECTS {
        uuid id PK
        uuid organization_id FK
        string name
        string key
        string status
        string priority
        uuid manager_id FK
        date deadline
        int progress
    }

    TASKS {
        uuid id PK
        uuid organization_id FK
        uuid project_id FK
        string title
        string status
        string priority
        uuid assignee_id FK
        uuid reporter_id FK
        datetime due_date
        int position
    }

    TICKETS {
        uuid id PK
        uuid organization_id FK
        string ticket_number
        string title
        string category
        string priority
        string status
        uuid requester_id FK
        uuid assignee_id FK
    }

    APPROVAL_REQUESTS {
        uuid id PK
        uuid organization_id FK
        string request_type
        string title
        string status
        numeric amount
        date start_date
        date end_date
        uuid requester_id FK
        uuid approver_id FK
    }

    NOTIFICATIONS {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        string type
        string title
        boolean is_read
        datetime created_at
    }

    AUDIT_LOGS {
        uuid id PK
        uuid organization_id FK
        uuid actor_id FK
        string action
        string resource_type
        string resource_id
        datetime created_at
    }
```
