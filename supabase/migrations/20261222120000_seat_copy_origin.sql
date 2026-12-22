-- S18: deleting an account takes back from a copy only what came from that account. So a copy
-- records the group it was made for, and whether its name and birthday are still the copied ones.
alter table players add column copied_group uuid references groups(id) on delete set null;
alter table players add column name_copied boolean not null default false;
alter table players add column birthday_copied boolean not null default false;
