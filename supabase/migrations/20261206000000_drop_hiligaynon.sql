-- Hiligaynon is no longer a supported language (revision 2 of the proposal: English and Filipino).
-- Existing assignments that asked for Hiligaynon fall back to Filipino, the closest supported
-- language, and the check constraint no longer accepts 'hil'.

update public.assignments set ai_language = 'fil' where ai_language = 'hil';

alter table public.assignments drop constraint if exists assignments_ai_language_check;
alter table public.assignments
  add constraint assignments_ai_language_check check (ai_language in ('en', 'fil', 'auto'));
