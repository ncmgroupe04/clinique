-- 0073 : avoirs plateforme bornés + atomiques.

create or replace function public.create_platform_credit_note(
  p_invoice_id uuid,
  p_amount integer,
  p_reason text,
  p_refund boolean default false,
  p_created_by uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.platform_invoices%rowtype;
  v_already_credited integer;
  v_already_refunded integer;
begin
  if p_invoice_id is null then return jsonb_build_object('ok', false, 'reason', 'invoice_not_found'); end if;
  if p_amount is null or p_amount <= 0 then return jsonb_build_object('ok', false, 'reason', 'invalid_amount'); end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 or char_length(p_reason) > 500 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_reason');
  end if;

  select * into v_invoice
    from public.platform_invoices
   where id = p_invoice_id
   for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'invoice_not_found'); end if;
  if v_invoice.status <> 'payee' then return jsonb_build_object('ok', false, 'reason', 'invoice_not_paid'); end if;

  select coalesce(sum(amount), 0)::integer into v_already_credited
    from public.platform_credit_notes
   where invoice_id = p_invoice_id;
  if v_already_credited + p_amount > v_invoice.amount then
    return jsonb_build_object('ok', false, 'reason', 'credit_limit');
  end if;

  if coalesce(p_refund, false) then
    select coalesce(sum(amount), 0)::integer into v_already_refunded
      from public.platform_credit_notes
     where invoice_id = p_invoice_id
       and refund = true;
    if v_already_refunded + p_amount > v_invoice.amount then
      return jsonb_build_object('ok', false, 'reason', 'refund_limit');
    end if;
  end if;

  insert into public.platform_credit_notes (invoice_id, amount, reason, refund, created_by)
  values (p_invoice_id, p_amount, btrim(p_reason), coalesce(p_refund, false), p_created_by);

  return jsonb_build_object('ok', true, 'invoice_id', p_invoice_id, 'amount', p_amount);
end;
$$;

revoke execute on function public.create_platform_credit_note(uuid, integer, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.create_platform_credit_note(uuid, integer, text, boolean, uuid) to service_role;
