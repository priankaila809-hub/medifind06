-- Optional. First sign up on the website with the email you want as admin, then run this once.
-- Change the email below. Admins can only be made here, never from the website.
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'YOUR_EMAIL@example.com');
