-- Before the confirm sheet: would this receipt be refused for a reason the user can fix or
-- should know? 'duplicate' (check 6) or 'too_many' (check 1), else null. Anti-cheat checks are
-- left to submit-receipt so a cheater can't probe them. The fingerprint must match
-- record_receipt's; tests/receipt-scenarios.sql checks both agree.
create function public.check_receipt(
  chain text, store_number text, purchased_at timestamptz, total_cents int, order_number text
) returns text
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  me uuid := auth.uid();
  ident record;
begin
  if me is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  if (select count(*) from public.receipt_attempts where user_id = me and created_at > now() - interval '1 hour') >= 10 then
    return 'too_many';
  end if;
  select * into ident from private.chain_identity(chain);
  if exists (select 1 from public.receipt_fingerprints where hash = encode(sha256(convert_to(lower(concat_ws('|',
          ident.key,
          coalesce(regexp_replace(store_number, '\D', '', 'g'), ''),
          to_char(purchased_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI'),
          total_cents::text,
          coalesce(regexp_replace(order_number, '\D', '', 'g'), ''))), 'UTF8')), 'hex')) then
    return 'duplicate';
  end if;
  return null;
end;
$$;
revoke execute on function public.check_receipt(text, text, timestamptz, int, text) from public, anon;
grant execute on function public.check_receipt(text, text, timestamptz, int, text) to authenticated;
