-- 0072 : coupon plateforme atomique + validation des champs numÃ©riques.

create or replace function public.apply_platform_coupon(
  p_invoice_id uuid,
  p_code text,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.platform_invoices%rowtype;
  v_coupon public.platform_coupons%rowtype;
  v_original_amount integer;
  v_existing_discount integer;
  v_base_before_coupon integer;
  v_coupon_discount integer;
  v_total_discount integer;
  v_base_after_coupon integer;
  v_vat_amount integer;
  v_amount integer;
begin
  if p_invoice_id is null or p_code is null or btrim(p_code) = '' then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select * into v_invoice
    from public.platform_invoices
   where id = p_invoice_id
   for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'invoice_not_found'); end if;
  if v_invoice.status <> 'en_attente' then return jsonb_build_object('ok', false, 'reason', 'invoice_closed'); end if;
  if v_invoice.coupon_id is not null then return jsonb_build_object('ok', false, 'reason', 'coupon_already_applied'); end if;

  select * into v_coupon
    from public.platform_coupons
   where lower(code) = lower(btrim(p_code))
   for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'coupon_not_found'); end if;
  if not v_coupon.active then return jsonb_build_object('ok', false, 'reason', 'coupon_inactive'); end if;
  if v_coupon.expires_at is not null and v_coupon.expires_at < now() then return jsonb_build_object('ok', false, 'reason', 'coupon_expired'); end if;
  if v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses then return jsonb_build_object('ok', false, 'reason', 'max_uses'); end if;

  v_original_amount := coalesce(v_invoice.original_amount, v_invoice.amount, 0);
  v_existing_discount := coalesce(v_invoice.discount_amount, 0);
  v_base_before_coupon := greatest(0, v_original_amount - v_existing_discount);
  if v_coupon.discount_type = 'percent' then
    v_coupon_discount := round(v_base_before_coupon * (least(100, v_coupon.discount_value)::numeric / 100))::integer;
  else
    v_coupon_discount := least(v_base_before_coupon, v_coupon.discount_value);
  end if;
  v_total_discount := v_existing_discount + v_coupon_discount;
  v_base_after_coupon := greatest(0, v_original_amount - v_total_discount);
  v_vat_amount := round(v_base_after_coupon * (coalesce(v_invoice.vat_rate, 0)::numeric / 100))::integer;
  v_amount := v_base_after_coupon + v_vat_amount;

  update public.platform_invoices
     set amount = v_amount,
         discount_amount = v_total_discount,
         vat_amount = v_vat_amount,
         coupon_id = v_coupon.id
   where id = v_invoice.id
     and coupon_id is null
     and status = 'en_attente';
  if not found then return jsonb_build_object('ok', false, 'reason', 'invoice_conflict'); end if;

  update public.platform_coupons
     set used_count = used_count + 1
   where id = v_coupon.id
     and (max_uses is null or used_count < max_uses);
  if not found then
    raise exception 'Limite du coupon atteinte' using errcode = 'P0001';
  end if;

  return jsonb_build_object('ok', true, 'coupon_id', v_coupon.id, 'discount_amount', v_coupon_discount, 'amount', v_amount);
end;
$$;

revoke execute on function public.apply_platform_coupon(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.apply_platform_coupon(uuid, text, uuid) to service_role;

/* `platform_coupons` : PG integer + checks existants ; `max_uses > 0`.
   Validation app rejette NaN, dÃ©cimaux et entiers <=0 avant insertion. */
