BEGIN;

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS email TEXT,
    ADD COLUMN IF NOT EXISTS username TEXT;

UPDATE public.users AS app_user
SET email = pg_catalog.lower(auth_user.email),
    username = COALESCE(
        app_user.username,
        'user_' || pg_catalog.substr(pg_catalog.replace(app_user.id::text, '-', ''), 1, 12)
    )
FROM auth.users AS auth_user
WHERE auth_user.id = app_user.id;

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique
    ON public.users (pg_catalog.lower(email))
    WHERE email IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique
    ON public.users (pg_catalog.lower(username))
    WHERE username IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_auth_user_to_public_users()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    existing_username TEXT;
    synced_username TEXT;
    synced_phone TEXT;
BEGIN
    SELECT app_user.username
    INTO existing_username
    FROM public.users AS app_user
    WHERE app_user.id = NEW.id;

    synced_username := pg_catalog.lower(pg_catalog.btrim(COALESCE(
        NULLIF(NEW.raw_user_meta_data ->> 'username', ''),
        existing_username,
        'user_' || pg_catalog.substr(pg_catalog.replace(NEW.id::text, '-', ''), 1, 12)
    )));

    IF synced_username !~ '^[a-z0-9_]{3,24}$' THEN
        RAISE EXCEPTION 'Invalid username';
    END IF;

    synced_phone := NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data ->> 'phone'), '');

    INSERT INTO public.users (id, full_name, phone, email, username)
    VALUES (
        NEW.id,
        COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''), synced_username),
        synced_phone,
        pg_catalog.lower(NEW.email),
        synced_username
    )
    ON CONFLICT (id) DO UPDATE
    SET full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.users.full_name),
        phone = COALESCE(EXCLUDED.phone, public.users.phone),
        email = EXCLUDED.email,
        username = EXCLUDED.username;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_auth_user_to_public_users() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS sync_auth_user_to_public_users ON auth.users;
CREATE TRIGGER sync_auth_user_to_public_users
    AFTER INSERT OR UPDATE OF email, raw_user_meta_data ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_auth_user_to_public_users();

COMMIT;