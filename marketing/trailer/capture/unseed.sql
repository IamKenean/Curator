-- Removes only the trailer cast from the LOCAL database.
delete from auth.users where email like '%@trailer.test';
