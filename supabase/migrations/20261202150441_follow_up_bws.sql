begin;

alter table public.follow_up_tasks
  add column offer_bws numeric(12,2),
  add column realized_bws numeric(12,2),
  add constraint follow_up_offer_bws_range
    check (offer_bws is null or (offer_bws >= 0 and offer_bws <= 999999999)),
  add constraint follow_up_realized_bws_range
    check (realized_bws is null or (realized_bws >= 0 and realized_bws <= 999999999)),
  add constraint follow_up_realized_bws_completed
    check (status = 'completed' or realized_bws is null);

comment on column public.follow_up_tasks.offer_bws is
  'Original offer BWS; never booked automatically into sales_entries.';
comment on column public.follow_up_tasks.realized_bws is
  'Explicit actual BWS on completion. NULL remains valid for legacy completed tasks.';

create function public.guard_follow_up_bws() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.status = 'completed' and new.realized_bws is null then
    if tg_op = 'INSERT' then
      raise exception 'An explicit realized BWS is required to complete an appointment'
        using errcode = '23514';
    elsif old.status <> 'completed' or old.realized_bws is not null then
      raise exception 'An explicit realized BWS is required to complete an appointment'
        using errcode = '23514';
    end if;
  end if;

  if tg_op = 'UPDATE' then
    if (new.status = 'completed' or old.status = 'completed')
       and new.offer_bws is distinct from old.offer_bws then
      raise exception 'The original offer BWS cannot change when completing or reopening an appointment'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_follow_up_bws() from public, anon, authenticated;

create trigger guard_follow_up_bws
before insert or update on public.follow_up_tasks
for each row execute function public.guard_follow_up_bws();

commit;
