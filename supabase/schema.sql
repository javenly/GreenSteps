-- =====================================================================
--  Javenly Green Steps — Supabase schema (idempotent; run in SQL Editor)
--  Safe to re-run. Creates tables, RLS, RPCs, storage bucket, realtime.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- helpers ------------------------------------------------------
create or replace function public.utc_today() returns date
language sql stable as $$ select (now() at time zone 'utc')::date $$;

-- Start of the current competition week (Monday 00:00 UTC)
create or replace function public.week_start_ts() returns timestamptz
language sql stable as $$ select date_trunc('week', now() at time zone 'utc') at time zone 'utc' $$;

-- ---------- tables -------------------------------------------------------
create table if not exists public.titles (
  id text primary key,
  name text not null,
  description text not null default '',
  cost int not null default 0 check (cost >= 0),
  sort int not null default 0
);

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  industry text,
  employee_count int not null default 1 check (employee_count between 1 and 1000000),
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  created_at timestamptz not null default now()
);

create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 40),
  description text not null default '' check (char_length(description) <= 240),
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists clubs_name_lower_idx on public.clubs (lower(name));

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text check (char_length(display_name) <= 40),
  bio text check (char_length(bio) <= 160),
  avatar_url text,
  account_type text check (account_type in ('personal', 'business')),
  onboarded boolean not null default false,
  business_id uuid references public.businesses(id) on delete set null,
  club_id uuid references public.clubs(id) on delete set null,
  title_id text not null default 'seedling' references public.titles(id),
  points_balance int not null default 0 check (points_balance >= 0),
  lifetime_points int not null default 0,
  challenges_completed int not null default 0,
  kg_saved numeric not null default 0,
  current_streak int not null default 0,
  longest_streak int not null default 0,
  last_active_date date,
  created_at timestamptz not null default now()
);
create index if not exists profiles_club_idx on public.profiles(club_id);
create index if not exists profiles_business_idx on public.profiles(business_id);

create table if not exists public.footprints (
  user_id uuid primary key references auth.users(id) on delete cascade,
  subject text not null check (subject in ('personal', 'business')),
  answers jsonb not null,
  total_kg numeric not null check (total_kg >= 0),
  headline_kg numeric not null check (headline_kg >= 0),   -- per person / per employee, compared with 1,500 kg
  breakdown jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.footprint_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  headline_kg numeric not null,
  total_kg numeric not null,
  breakdown jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists footprint_history_user_idx on public.footprint_history(user_id, created_at desc);

create table if not exists public.challenges (
  id text primary key,
  title text not null,
  description text not null,
  category text not null check (category in ('energy','transport','food','waste','water','shopping','community','workplace')),
  audience text not null default 'personal' check (audience in ('personal','business','both')),
  points int not null check (points > 0),
  kg_saved numeric not null default 0,
  active boolean not null default true
);

create table if not exists public.challenge_completions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_id text not null references public.challenges(id),
  completed_on date not null default public.utc_today(),
  points int not null,
  created_at timestamptz not null default now(),
  unique (user_id, challenge_id, completed_on)
);

create table if not exists public.point_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  club_id uuid references public.clubs(id) on delete set null,
  points int not null,
  source text not null check (source in ('challenge','club_prize')),
  created_at timestamptz not null default now()
);
create index if not exists point_events_week_idx on public.point_events(created_at);
create index if not exists point_events_user_idx on public.point_events(user_id, created_at);
create index if not exists point_events_club_idx on public.point_events(club_id, created_at);

create table if not exists public.badges (
  id text primary key,
  name text not null,
  description text not null,
  metric text not null check (metric in ('challenges','streak','points','kg_saved','club','business','survey','under_target')),
  threshold numeric not null,
  icon text not null default 'leaf',
  sort int not null default 0
);

create table if not exists public.user_badges (
  user_id uuid not null references auth.users(id) on delete cascade,
  badge_id text not null references public.badges(id) on delete cascade,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

create table if not exists public.user_titles (
  user_id uuid not null references auth.users(id) on delete cascade,
  title_id text not null references public.titles(id) on delete cascade,
  acquired_at timestamptz not null default now(),
  primary key (user_id, title_id)
);

create table if not exists public.weekly_events (
  id int generated always as identity primary key,
  name text not null,
  description text not null,
  category text not null,
  multiplier numeric not null default 1.5
);

create table if not exists public.club_weekly_results (
  week_start date primary key,
  club_id uuid references public.clubs(id) on delete set null,
  club_name text not null,
  score int not null,
  prize_points int not null,
  settled_at timestamptz not null default now()
);

-- ---------- seed data (catalogs, not users) ---------------------------------
insert into public.titles (id, name, description, cost, sort) values
 ('seedling','Seedling','Everyone starts somewhere.',0,0),
 ('sprout','Sprout','Your first real habits are taking root.',150,1),
 ('recycler','Sorting Hat','You know which bin everything belongs in.',300,2),
 ('trailblazer','Trailblazer','Leaving a lighter footprint on every path.',600,3),
 ('compost_captain','Compost Captain','Nothing goes to waste on your watch.',900,4),
 ('solar_spirit','Solar Spirit','Running on sunshine, mostly.',1500,5),
 ('carbon_cutter','Carbon Cutter','Trimming emissions one habit at a time.',2500,6),
 ('forest_guardian','Forest Guardian','Protector of the canopy.',4000,7),
 ('climate_champion','Climate Champion','A proven, consistent difference-maker.',7000,8),
 ('earth_steward','Earth Steward','The highest honour the Steps can give.',12000,9),
 ('kofi_supporter','Ko-fi Supporter','Unlocked free by donating on Ko-fi with your app username.',0,10)
on conflict (id) do update set name=excluded.name, description=excluded.description, cost=excluded.cost, sort=excluded.sort;

insert into public.challenges (id,title,description,category,audience,points,kg_saved) values
 ('p-lights-off','Lights out','Turn off every light in rooms you are not using today.','energy','personal',10,0.2),
 ('p-cold-wash','Cold wash','Run your laundry on a cold cycle.','energy','personal',15,0.6),
 ('p-line-dry','Line dry','Hang clothes to dry instead of using the dryer.','energy','personal',20,2.4),
 ('p-thermostat','Two degrees','Set your thermostat 2° closer to the outdoor temperature.','energy','personal',20,3.0),
 ('p-unplug','Unplug the idlers','Unplug chargers and devices you are not using.','energy','personal',10,0.3),
 ('p-short-shower','Five-minute shower','Keep your shower to five minutes or less.','water','personal',15,0.5),
 ('p-tap-off','Tap off','Turn the tap off while brushing your teeth and washing up.','water','personal',10,0.1),
 ('p-full-load','Full loads only','Only run the dishwasher or washer with a full load.','water','personal',10,0.4),
 ('p-walk','Walk it','Replace one short car trip with walking.','transport','personal',25,1.7),
 ('p-bike','Pedal power','Replace one short car trip with a bike ride.','transport','personal',25,1.7),
 ('p-transit','Ride the bus or train','Take public transit instead of driving today.','transport','personal',30,3.5),
 ('p-carpool','Share the ride','Carpool for at least one trip.','transport','personal',25,2.0),
 ('p-no-idle','No idling','Switch the engine off whenever you are parked and waiting.','transport','personal',10,0.5),
 ('p-meatless','Meat-free day','Eat no meat today.','food','personal',30,2.5),
 ('p-plant-lunch','Plant-based lunch','Make lunch fully plant-based.','food','personal',20,1.0),
 ('p-leftovers','Finish the fridge','Cook a meal using food that would otherwise go to waste.','food','personal',20,1.5),
 ('p-local','Local produce','Buy fruit or vegetables grown close to home.','food','personal',15,0.4),
 ('p-reusable-bottle','Refill, don''t buy','Use a refillable bottle all day instead of buying bottled drinks.','waste','personal',10,0.2),
 ('p-bag','Bring your own bag','Carry a reusable bag for every purchase today.','waste','personal',10,0.1),
 ('p-recycle','Sort it right','Rinse and sort your recycling today.','waste','personal',10,0.3),
 ('p-compost','Compost the scraps','Compost your food scraps instead of binning them.','waste','personal',20,0.8),
 ('p-no-single-use','Skip single-use','Go the whole day without single-use plastic.','waste','personal',20,0.3),
 ('p-repair','Repair, don''t replace','Fix something that is broken instead of buying new.','shopping','personal',30,4.0),
 ('p-secondhand','Buy second-hand','Buy something second-hand rather than new.','shopping','personal',30,5.0),
 ('p-no-buy','No-buy day','Buy nothing non-essential today.','shopping','personal',15,1.0),
 ('p-unsubscribe','Clear the inbox','Unsubscribe from five marketing emails and delete old storage.','shopping','personal',10,0.1),
 ('p-tell-friend','Spread the word','Tell one person about a habit you have changed.','community','personal',15,0),
 ('p-litter','Pick up five','Pick up five pieces of litter outdoors.','community','personal',20,0.1),
 ('p-plant','Plant something','Plant a seed, herb, or tree.','community','personal',30,1.0),
 ('b-lights','Office lights audit','Switch off lights and equipment in unused rooms before leaving.','workplace','business',20,1.5),
 ('b-print','Paperless day','Go the full workday without printing.','workplace','business',20,1.0),
 ('b-remote','Remote-first day','Offer or take a work-from-home day to skip a commute.','workplace','business',30,4.0),
 ('b-meeting','Virtual over travel','Replace one in-person trip with a video meeting.','workplace','business',40,25.0),
 ('b-shutdown','Full shutdown','Shut down (not sleep) all computers and screens at close.','workplace','business',20,0.8),
 ('b-supplier','Greener supplier check','Ask one supplier about their emissions or recycled-content options.','workplace','business',30,0),
 ('b-recycle-audit','Bin audit','Check that office recycling and waste bins are labelled and used correctly.','workplace','business',20,0.5),
 ('b-hvac','HVAC setback','Set heating and cooling back for unoccupied hours.','workplace','business',30,6.0),
 ('b-catering','Plant-based catering','Choose a vegetarian or vegan option for the next team meal.','workplace','business',25,3.0),
 ('b-fleet','Fleet efficiency','Combine deliveries or routes to cut vehicle miles today.','workplace','business',35,10.0),
 ('b-tell-team','Share the footprint','Share this week''s footprint tips with your team.','community','business',15,0),
 ('x-water-leak','Leak hunt','Check taps, toilets, and pipes for leaks.','water','both',20,0.6),
 ('x-reuse','Reuse it twice','Find a second use for something you were about to throw out.','waste','both',15,0.4),
 ('x-stairs','Take the stairs','Use the stairs instead of the elevator.','energy','both',10,0.05)
on conflict (id) do update set title=excluded.title, description=excluded.description, category=excluded.category,
  audience=excluded.audience, points=excluded.points, kg_saved=excluded.kg_saved;

insert into public.badges (id,name,description,metric,threshold,icon,sort) values
 ('first_step','First Step','Complete your first challenge.','challenges',1,'footprints',1),
 ('ten_down','Ten Down','Complete 10 challenges.','challenges',10,'check',2),
 ('fifty_strong','Fifty Strong','Complete 50 challenges.','challenges',50,'medal',3),
 ('century','Centurion','Complete 100 challenges.','challenges',100,'award',4),
 ('streak_3','Three in a Row','Keep a 3-day streak.','streak',3,'flame',5),
 ('streak_7','Full Week','Keep a 7-day streak.','streak',7,'flame',6),
 ('streak_30','Habit Formed','Keep a 30-day streak.','streak',30,'flame',7),
 ('points_500','Rooted','Earn 500 eco-points.','points',500,'sprout',8),
 ('points_2500','Growing','Earn 2,500 eco-points.','points',2500,'trees',9),
 ('points_10000','Canopy','Earn 10,000 eco-points.','points',10000,'trees',10),
 ('kg_10','10 kg Lighter','Save an estimated 10 kg CO₂e.','kg_saved',10,'cloud',11),
 ('kg_100','100 kg Lighter','Save an estimated 100 kg CO₂e.','kg_saved',100,'cloud',12),
 ('kg_500','Half a Tonne','Save an estimated 500 kg CO₂e.','kg_saved',500,'globe',13),
 ('surveyed','Know Your Number','Complete the footprint survey.','survey',1,'clipboard',14),
 ('paris_aligned','Paris Aligned','Reach a footprint under 1.5 t CO₂e/year.','under_target',1,'globe',15),
 ('club_member','Team Player','Join a club.','club',1,'users',16),
 ('company_green','Company Green','Join a business account.','business',1,'building',17)
on conflict (id) do update set name=excluded.name, description=excluded.description, metric=excluded.metric,
  threshold=excluded.threshold, icon=excluded.icon, sort=excluded.sort;

insert into public.weekly_events (name, description, category, multiplier)
select * from (values
 ('Energy Week','Every energy challenge earns 50% more points for your club.','energy',1.5),
 ('Move Week','Transport challenges earn 50% more points this week.','transport',1.5),
 ('Plate Week','Food challenges earn 50% more points this week.','food',1.5),
 ('Zero Waste Week','Waste challenges earn 50% more points this week.','waste',1.5),
 ('Water Week','Water challenges earn 50% more points this week.','water',1.5),
 ('Mindful Buying Week','Shopping challenges earn 50% more points this week.','shopping',1.5),
 ('Neighbourhood Week','Community challenges earn 50% more points this week.','community',1.5)
) as v(name, description, category, multiplier)
where not exists (select 1 from public.weekly_events);

-- ---------- new-user trigger ----------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare base text; candidate text; n int := 0; meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  base := lower(regexp_replace(coalesce(split_part(new.email, '@', 1), 'eco'), '[^a-zA-Z0-9]', '', 'g'));
  if char_length(base) < 3 then base := 'eco' || base; end if;
  base := left(base, 14);
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    n := n + 1;
    candidate := base || floor(random() * 9000 + 1000)::int::text;
    exit when n > 25;
  end loop;
  insert into public.profiles (id, username, display_name, avatar_url)
  values (new.id, candidate,
          nullif(left(coalesce(meta->>'full_name', meta->>'name', ''), 40), ''),
          nullif(coalesce(meta->>'avatar_url', meta->>'picture', ''), ''));
  insert into public.user_titles (user_id, title_id) values (new.id, 'seedling');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- badge engine ------------------------------------------------------
create or replace function public.evaluate_badges(uid uuid) returns text[]
language plpgsql security definer set search_path = public as $$
declare b record; val numeric; p public.profiles%rowtype; fp numeric; got text[] := '{}';
begin
  select * into p from public.profiles where id = uid;
  if not found then return got; end if;
  select headline_kg into fp from public.footprints where user_id = uid;
  for b in select * from public.badges where id not in (select badge_id from public.user_badges where user_id = uid) loop
    val := case b.metric
      when 'challenges' then p.challenges_completed
      when 'streak' then p.longest_streak
      when 'points' then p.lifetime_points
      when 'kg_saved' then p.kg_saved
      when 'club' then (p.club_id is not null)::int
      when 'business' then (p.business_id is not null)::int
      when 'survey' then (fp is not null)::int
      when 'under_target' then (fp is not null and fp < 1500)::int
      else 0 end;
    if val >= b.threshold then
      insert into public.user_badges (user_id, badge_id) values (uid, b.id) on conflict do nothing;
      got := got || b.name;
    end if;
  end loop;
  return got;
end $$;

-- ---------- weekly event / daily set ----------------------------------------------
create or replace function public.current_event() returns public.weekly_events
language sql stable security definer set search_path = public as $$
  select e.* from public.weekly_events e
  order by e.id
  offset (floor(extract(epoch from public.week_start_ts()) / 604800)::int % greatest((select count(*) from public.weekly_events), 1))
  limit 1
$$;

create or replace function public.daily_challenges(p_date date default null) returns setof public.challenges
language sql stable security definer set search_path = public as $$
  with me as (select coalesce(account_type, 'personal') as t from public.profiles where id = auth.uid()),
  d as (select coalesce(p_date, public.utc_today()) as d)
  select c.* from public.challenges c, me, d
  where c.active and (c.audience = 'both' or c.audience = me.t)
  order by md5(c.id || d.d::text)
  limit 5
$$;

-- ---------- onboarding & footprint --------------------------------------------------
create or replace function public.complete_onboarding(
  p_username text, p_display_name text, p_account_type text,
  p_business_name text default null, p_industry text default null, p_employees int default 1
) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); bid uuid; uname text := lower(trim(p_username));
begin
  if uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  if uname !~ '^[a-z0-9_]{3,20}$' then raise exception 'Usernames are 3–20 letters, numbers or underscores'; end if;
  if p_account_type not in ('personal','business') then raise exception 'Invalid account type'; end if;
  if exists (select 1 from public.profiles where username = uname and id <> uid) then
    raise exception 'That username is taken';
  end if;
  if p_account_type = 'business' then
    if coalesce(trim(p_business_name), '') = '' then raise exception 'Enter your business name'; end if;
    select business_id into bid from public.profiles where id = uid;
    if bid is null then
      insert into public.businesses (owner_id, name, industry, employee_count)
      values (uid, trim(p_business_name), p_industry, greatest(coalesce(p_employees, 1), 1))
      returning id into bid;
    end if;
  end if;
  update public.profiles
     set username = uname,
         display_name = nullif(left(trim(coalesce(p_display_name, '')), 40), ''),
         account_type = p_account_type,
         business_id = case when p_account_type = 'business' then bid else business_id end,
         onboarded = true
   where id = uid;
  perform public.evaluate_badges(uid);
end $$;

create or replace function public.save_footprint(
  p_subject text, p_answers jsonb, p_total numeric, p_headline numeric, p_breakdown jsonb
) returns text[] language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  if p_total < 0 or p_total > 1e10 or p_headline < 0 or p_headline > 1e10 then raise exception 'Invalid footprint'; end if;
  insert into public.footprints (user_id, subject, answers, total_kg, headline_kg, breakdown, updated_at)
  values (uid, p_subject, p_answers, p_total, p_headline, p_breakdown, now())
  on conflict (user_id) do update
    set subject = excluded.subject, answers = excluded.answers, total_kg = excluded.total_kg,
        headline_kg = excluded.headline_kg, breakdown = excluded.breakdown, updated_at = now();
  insert into public.footprint_history (user_id, headline_kg, total_kg, breakdown)
  values (uid, p_headline, p_total, p_breakdown);
  if p_subject = 'business' and (p_answers->>'employees') ~ '^\d+$' then
    update public.businesses
       set employee_count = greatest(1, least(1000000, (p_answers->>'employees')::int))
     where owner_id = uid;
  end if;
  return public.evaluate_badges(uid);
end $$;

-- ---------- challenges --------------------------------------------------------------
create or replace function public.complete_challenge(p_challenge text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); prof public.profiles%rowtype; ch public.challenges%rowtype;
  ev public.weekly_events%rowtype; pts int; today date := public.utc_today(); streak int; badges text[]; bonus boolean := false;
begin
  if uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  select * into prof from public.profiles where id = uid for update;
  if not found or not prof.onboarded then raise exception 'Finish setting up your account first'; end if;
  select c.* into ch from public.daily_challenges(today) c where c.id = p_challenge;
  if not found then raise exception 'That challenge is not in today''s set'; end if;
  ev := public.current_event();
  pts := ch.points;
  if ev.category = ch.category then pts := round(pts * ev.multiplier); bonus := true; end if;
  begin
    insert into public.challenge_completions (user_id, challenge_id, completed_on, points)
    values (uid, ch.id, today, pts);
  exception when unique_violation then
    raise exception 'You already completed this challenge today';
  end;
  if prof.last_active_date = today then streak := prof.current_streak;
  elsif prof.last_active_date = today - 1 then streak := prof.current_streak + 1;
  else streak := 1; end if;
  update public.profiles set
    points_balance = points_balance + pts, lifetime_points = lifetime_points + pts,
    challenges_completed = challenges_completed + 1, kg_saved = kg_saved + ch.kg_saved,
    current_streak = streak, longest_streak = greatest(longest_streak, streak), last_active_date = today
  where id = uid;
  insert into public.point_events (user_id, club_id, points, source) values (uid, prof.club_id, pts, 'challenge');
  badges := public.evaluate_badges(uid);
  return jsonb_build_object('points', pts, 'event_bonus', bonus, 'streak', streak, 'new_badges', to_jsonb(badges));
end $$;

create or replace function public.my_completions_today() returns setof text
language sql stable security definer set search_path = public as $$
  select challenge_id from public.challenge_completions where user_id = auth.uid() and completed_on = public.utc_today()
$$;

create table if not exists public.kofi_donations (
  kofi_transaction_id text primary key,
  from_name text not null,
  matched_user_id uuid references public.profiles(id) on delete set null,
  type text not null,
  amount text,
  currency text,
  created_at timestamptz not null default now()
);

alter table public.kofi_donations enable row level security;

-- ---------- titles ---------------------------------------------------------------------
create or replace function public.buy_title(p_title text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t public.titles%rowtype; bal int;
begin
  if uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  select * into t from public.titles where id = p_title;
  if not found then raise exception 'Unknown title'; end if;
  if t.id = 'kofi_supporter' then raise exception 'This title is unlocked by donating on Ko-fi'; end if;
  if exists (select 1 from public.user_titles where user_id = uid and title_id = p_title) then raise exception 'You already own this title'; end if;
  select points_balance into bal from public.profiles where id = uid for update;
  if bal < t.cost then raise exception 'Not enough eco-points'; end if;
  update public.profiles set points_balance = points_balance - t.cost where id = uid;
  insert into public.user_titles (user_id, title_id) values (uid, p_title);
end $$;

create or replace function public.equip_title(p_title text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if not exists (select 1 from public.user_titles where user_id = uid and title_id = p_title) then
    raise exception 'You do not own this title';
  end if;
  update public.profiles set title_id = p_title where id = uid;
end $$;

-- ---------- clubs ------------------------------------------------------------------------
create or replace function public.create_club(p_name text, p_description text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid;
begin
  if uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  if (select club_id from public.profiles where id = uid) is not null then raise exception 'Leave your current club first'; end if;
  if exists (select 1 from public.clubs where lower(name) = lower(trim(p_name))) then raise exception 'A club with that name already exists'; end if;
  insert into public.clubs (name, description, owner_id) values (trim(p_name), coalesce(trim(p_description), ''), uid) returning id into cid;
  update public.profiles set club_id = cid where id = uid;
  perform public.evaluate_badges(uid);
  return cid;
end $$;

create or replace function public.join_club(p_club uuid) returns text[]
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  if (select club_id from public.profiles where id = uid) is not null then raise exception 'Leave your current club first'; end if;
  if not exists (select 1 from public.clubs where id = p_club) then raise exception 'Club not found'; end if;
  if (select count(*) from public.profiles where club_id = p_club) >= 50 then raise exception 'This club is full (50 members)'; end if;
  update public.profiles set club_id = p_club where id = uid;
  return public.evaluate_badges(uid);
end $$;

create or replace function public.leave_club() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid; nxt uuid;
begin
  select club_id into cid from public.profiles where id = uid;
  if cid is null then return; end if;
  update public.profiles set club_id = null where id = uid;
  if (select owner_id from public.clubs where id = cid) = uid then
    select id into nxt from public.profiles where club_id = cid order by created_at limit 1;
    if nxt is null then delete from public.clubs where id = cid;
    else update public.clubs set owner_id = nxt where id = cid; end if;
  end if;
end $$;

create or replace function public.club_members(p_club uuid)
returns table (user_id uuid, username text, display_name text, avatar_url text, title_name text, weekly_points bigint, lifetime_points int, is_owner boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name, p.avatar_url, t.name,
         coalesce((select sum(e.points) from public.point_events e
                    where e.user_id = p.id and e.club_id = p_club and e.source = 'challenge'
                      and e.created_at >= public.week_start_ts()), 0)::bigint,
         p.lifetime_points, (c.owner_id = p.id)
  from public.profiles p
  join public.clubs c on c.id = p_club
  left join public.titles t on t.id = p.title_id
  where p.club_id = p_club
  order by 6 desc, p.username
$$;

-- ---------- leaderboards ------------------------------------------------------------------------
create or replace function public.leaderboard_users(p_scope text default 'weekly', p_limit int default 50)
returns table (rank bigint, user_id uuid, username text, display_name text, avatar_url text, title_name text, club_name text, points bigint)
language sql stable security definer set search_path = public as $$
  with scores as (
    select p.id,
      case when p_scope = 'all' then p.lifetime_points::bigint
           else coalesce((select sum(e.points) from public.point_events e where e.user_id = p.id and e.created_at >= public.week_start_ts()), 0)::bigint end as pts
    from public.profiles p where p.onboarded
  )
  select rank() over (order by s.pts desc), p.id, p.username, p.display_name, p.avatar_url, t.name, c.name, s.pts
  from scores s join public.profiles p on p.id = s.id
  left join public.titles t on t.id = p.title_id
  left join public.clubs c on c.id = p.club_id
  where s.pts > 0
  order by s.pts desc, p.username
  limit least(greatest(p_limit, 1), 100)
$$;

create or replace function public.leaderboard_clubs(p_scope text default 'weekly', p_limit int default 50)
returns table (rank bigint, club_id uuid, name text, description text, member_count bigint, points bigint)
language sql stable security definer set search_path = public as $$
  with scores as (
    select c.id,
      coalesce((select sum(e.points) from public.point_events e
                 where e.club_id = c.id and e.source = 'challenge'
                   and (p_scope = 'all' or e.created_at >= public.week_start_ts())), 0)::bigint as pts
    from public.clubs c
  )
  select rank() over (order by s.pts desc), c.id, c.name, c.description,
         (select count(*) from public.profiles p where p.club_id = c.id), s.pts
  from scores s join public.clubs c on c.id = s.id
  order by s.pts desc, c.created_at
  limit least(greatest(p_limit, 1), 100)
$$;

-- Settles the most recent finished week. Idempotent: anyone may call it, only the first call does work.
create or replace function public.settle_week() returns void
language plpgsql security definer set search_path = public as $$
declare w_start timestamptz := public.week_start_ts() - interval '7 days'; w_end timestamptz := public.week_start_ts();
        win uuid; win_name text; win_score int; prize constant int := 100; inserted int;
begin
  if exists (select 1 from public.club_weekly_results where week_start = w_start::date) then return; end if;
  select e.club_id, c.name, sum(e.points)::int into win, win_name, win_score
  from public.point_events e join public.clubs c on c.id = e.club_id
  where e.source = 'challenge' and e.created_at >= w_start and e.created_at < w_end
  group by e.club_id, c.name, c.created_at
  order by sum(e.points) desc, c.created_at
  limit 1;
  if win is null then return; end if;
  insert into public.club_weekly_results (week_start, club_id, club_name, score, prize_points)
  values (w_start::date, win, win_name, win_score, prize) on conflict (week_start) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return; end if;
  -- Only members who earned points for the club during that week share the prize
  with earners as (
    select distinct e.user_id from public.point_events e
    where e.club_id = win and e.source = 'challenge' and e.created_at >= w_start and e.created_at < w_end
  ), upd as (
    update public.profiles p set points_balance = points_balance + prize, lifetime_points = lifetime_points + prize
    from earners where p.id = earners.user_id returning p.id
  )
  insert into public.point_events (user_id, club_id, points, source)
  select id, win, prize, 'club_prize' from upd;
end $$;

-- ---------- businesses -----------------------------------------------------------------------------------
create or replace function public.join_business(p_code text) returns text[]
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); bid uuid;
begin
  if uid is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  if (select account_type from public.profiles where id = uid) = 'business' then raise exception 'Business accounts cannot join another business'; end if;
  select id into bid from public.businesses where invite_code = upper(trim(p_code));
  if bid is null then raise exception 'No business matches that code'; end if;
  update public.profiles set business_id = bid where id = uid;
  return public.evaluate_badges(uid);
end $$;

create or replace function public.leave_business() returns void
language plpgsql security definer set search_path = public as $$
begin
  if (select account_type from public.profiles where id = auth.uid()) = 'business' then raise exception 'Business owners cannot leave their own business'; end if;
  update public.profiles set business_id = null where id = auth.uid();
end $$;

create or replace function public.business_overview(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); b public.businesses%rowtype; fp public.footprints%rowtype; is_owner boolean; members jsonb;
begin
  if (select business_id from public.profiles where id = uid) is distinct from p_business then raise exception 'Not a member of this business'; end if;
  select * into b from public.businesses where id = p_business;
  is_owner := b.owner_id = uid;
  select * into fp from public.footprints where user_id = b.owner_id;
  select coalesce(jsonb_agg(m order by (m->>'weekly_points')::int desc), '[]'::jsonb) into members from (
    select jsonb_build_object('user_id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
      'is_owner', p.id = b.owner_id,
      'weekly_points', coalesce((select sum(e.points) from public.point_events e where e.user_id = p.id and e.created_at >= public.week_start_ts()), 0)) as m
    from public.profiles p where p.business_id = p_business
  ) q;
  return jsonb_build_object(
    'id', b.id, 'name', b.name, 'industry', b.industry, 'employee_count', b.employee_count,
    'invite_code', case when is_owner then b.invite_code else null end, 'is_owner', is_owner,
    'footprint', case when fp.user_id is null then null else jsonb_build_object('total_kg', fp.total_kg, 'headline_kg', fp.headline_kg, 'breakdown', fp.breakdown, 'updated_at', fp.updated_at) end,
    'members', members);
end $$;

-- ---------- account deletion (store requirement) --------------------------------------------------------------
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ---------- row level security --------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.clubs enable row level security;
alter table public.titles enable row level security;
alter table public.footprints enable row level security;
alter table public.footprint_history enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_completions enable row level security;
alter table public.point_events enable row level security;
alter table public.badges enable row level security;
alter table public.user_badges enable row level security;
alter table public.user_titles enable row level security;
alter table public.weekly_events enable row level security;
alter table public.club_weekly_results enable row level security;

revoke all on all tables in schema public from anon, authenticated;

grant select on public.profiles, public.clubs, public.titles, public.challenges, public.badges,
  public.user_badges, public.weekly_events, public.club_weekly_results to authenticated;
grant select on public.footprints, public.footprint_history, public.challenge_completions,
  public.point_events, public.user_titles, public.businesses to authenticated;
-- Members may only edit cosmetic fields; points, streaks, titles, club etc. change through RPCs only.
grant update (username, display_name, bio, avatar_url) on public.profiles to authenticated;

drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles self update" on public.profiles;
create policy "profiles self update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "clubs readable" on public.clubs;
create policy "clubs readable" on public.clubs for select to authenticated using (true);
drop policy if exists "titles readable" on public.titles;
create policy "titles readable" on public.titles for select to authenticated using (true);
drop policy if exists "challenges readable" on public.challenges;
create policy "challenges readable" on public.challenges for select to authenticated using (true);
drop policy if exists "badges readable" on public.badges;
create policy "badges readable" on public.badges for select to authenticated using (true);
drop policy if exists "user badges readable" on public.user_badges;
create policy "user badges readable" on public.user_badges for select to authenticated using (true);
drop policy if exists "events readable" on public.weekly_events;
create policy "events readable" on public.weekly_events for select to authenticated using (true);
drop policy if exists "results readable" on public.club_weekly_results;
create policy "results readable" on public.club_weekly_results for select to authenticated using (true);

drop policy if exists "own footprint" on public.footprints;
create policy "own footprint" on public.footprints for select to authenticated using (user_id = auth.uid());
drop policy if exists "own footprint history" on public.footprint_history;
create policy "own footprint history" on public.footprint_history for select to authenticated using (user_id = auth.uid());
drop policy if exists "own completions" on public.challenge_completions;
create policy "own completions" on public.challenge_completions for select to authenticated using (user_id = auth.uid());
drop policy if exists "own point events" on public.point_events;
create policy "own point events" on public.point_events for select to authenticated using (user_id = auth.uid());
drop policy if exists "own titles" on public.user_titles;
create policy "own titles" on public.user_titles for select to authenticated using (user_id = auth.uid());
drop policy if exists "business members read" on public.businesses;
create policy "business members read" on public.businesses for select to authenticated
  using (owner_id = auth.uid() or id = (select business_id from public.profiles where id = auth.uid()));

-- ---------- function privileges -----------------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.evaluate_badges(uuid) from authenticated;
grant execute on function
  public.daily_challenges(date), public.current_event(), public.complete_onboarding(text,text,text,text,text,int),
  public.save_footprint(text,jsonb,numeric,numeric,jsonb), public.complete_challenge(text), public.my_completions_today(),
  public.buy_title(text), public.equip_title(text), public.create_club(text,text), public.join_club(uuid), public.leave_club(),
  public.club_members(uuid), public.leaderboard_users(text,int), public.leaderboard_clubs(text,int), public.settle_week(),
  public.join_business(text), public.leave_business(), public.business_overview(uuid), public.delete_my_account()
to authenticated;

-- ---------- storage: avatars ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "avatars public read" on storage.objects;
create policy "avatars public read" on storage.objects for select using (bucket_id = 'avatars');
drop policy if exists "avatars own upload" on storage.objects;
create policy "avatars own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars own update" on storage.objects;
create policy "avatars own update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars own delete" on storage.objects;
create policy "avatars own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- realtime (live profiles, badges, personal points) ---------------------------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table public.profiles; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.user_badges; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.point_events; exception when duplicate_object then null; end;
end $$;

-- Optional: settle weekly club prizes automatically even if nobody opens the app (Database > Extensions > pg_cron)
-- select cron.schedule('settle-club-week', '5 0 * * 1', $$ select public.settle_week(); $$);
