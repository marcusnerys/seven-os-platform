-- Reserva pública: repetir o envio da mesma reserva devolve sucesso em vez de
-- "horário ocupado", e telefone com mais de 20 caracteres é recusado.
-- O resto da função é igual ao da migration 0014.
create or replace function public.beautyos_create_appointment_ratelimited(
  p_empresa_id uuid,
  p_client_name text,
  p_client_phone text,
  p_service text,
  p_date date,
  p_time text,
  p_price numeric,
  p_duration integer,
  p_notes text
)
returns json
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_by_phone  int;
  v_by_studio int;
  v_inicio    int;
  v_fim       int;
  v_conflito  int;
  v_servico   text;
  v_preco     numeric;
  v_duracao   int;
  v_hoje      date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not exists (select 1 from beautyos_empresas where id = p_empresa_id) then
    return json_build_object('error', 'estudio_inexistente');
  end if;

  if p_client_name is null or length(trim(p_client_name)) = 0 or length(p_client_name) > 120 then
    return json_build_object('error', 'nome_invalido');
  end if;

  -- A coluna aceita texto livre: um telefone enorme entrava no cadastro.
  if length(coalesce(p_client_phone, '')) > 20 then
    return json_build_object('error', 'telefone_invalido');
  end if;

  if p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    return json_build_object('error', 'horario_invalido');
  end if;

  if p_date is null or p_date > v_hoje + 90 then
    return json_build_object('error', 'data_invalida');
  end if;

  select name, price, coalesce(duration, 60)
    into v_servico, v_preco, v_duracao
  from beautyos_services
  where empresa_id = p_empresa_id and name = p_service
  limit 1;

  if not found then
    return json_build_object('error', 'servico_inexistente');
  end if;

  if v_duracao <= 0 then
    return json_build_object('error', 'duracao_invalida');
  end if;

  if (p_date + p_time::time) < (now() at time zone 'America/Sao_Paulo') then
    return json_build_object('error', 'horario_no_passado');
  end if;

  -- Uma reserva por vez neste negócio, até o fim da transação.
  perform pg_advisory_xact_lock(hashtextextended(p_empresa_id::text, 0));

  -- A internet caiu depois de gravar e a pessoa tocou de novo: a reserva é a
  -- mesma. Sem isto ela lia "horário ocupado" pela própria reserva.
  if exists (
    select 1 from beautyos_appointments
    where empresa_id = p_empresa_id
      and client_id is null
      and status = 'Pendente'
      and date = p_date
      and time = p_time
      and service = v_servico
      and client_name = trim(p_client_name)
      and coalesce(client_phone, '') = coalesce(p_client_phone, '')
      and criado_em > now() - interval '1 hour'
  ) then
    return json_build_object('ok', true);
  end if;

  if p_client_phone is not null and p_client_phone <> '' then
    select count(*) into v_by_phone
    from beautyos_appointments
    where client_phone = p_client_phone
      and empresa_id = p_empresa_id
      and criado_em > now() - interval '1 hour';

    if v_by_phone >= 3 then
      return json_build_object('error', 'rate_limit_phone');
    end if;
  end if;

  select count(*) into v_by_studio
  from beautyos_appointments
  where empresa_id = p_empresa_id
    and client_id is null
    and status = 'Pendente'
    and criado_em > now() - interval '1 hour';

  if v_by_studio >= 20 then
    return json_build_object('error', 'rate_limit_studio');
  end if;

  v_inicio := extract(hour from p_time::time) * 60 + extract(minute from p_time::time);
  v_fim    := v_inicio + v_duracao;

  select count(*) into v_conflito
  from beautyos_appointments
  where empresa_id = p_empresa_id
    and date = p_date
    and status <> 'Cancelado'
    and v_inicio < (extract(hour from time::time) * 60 + extract(minute from time::time) + coalesce(duration, 60))
    and v_fim    > (extract(hour from time::time) * 60 + extract(minute from time::time));

  if v_conflito > 0 then
    return json_build_object('error', 'horario_ocupado');
  end if;

  insert into beautyos_appointments (
    empresa_id, client_id, client_name, client_phone,
    service, date, time, price, duration, status, notes
  ) values (
    p_empresa_id, null, trim(p_client_name), p_client_phone,
    v_servico, p_date, p_time, v_preco, v_duracao, 'Pendente', left(p_notes, 500)
  );

  insert into beautyos_notifications (empresa_id, title, message, type, read)
  values (
    p_empresa_id,
    'Nova reserva recebida',
    v_servico || ' • ' || to_char(p_date, 'DD/MM') || ' às ' || p_time || E'\n' || 'Cliente: ' || trim(p_client_name),
    'booking',
    false
  );

  return json_build_object('ok', true);
end;
$function$;
