-- S14: a seat link can copy a person into a new player. The copy is deleted with the original.
alter table players add column copied_from uuid references players(id) on delete set null;
create index players_copied_from on players(copied_from) where copied_from is not null;
