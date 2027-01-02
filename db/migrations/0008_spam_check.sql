-- What the spam check said about a message: 'person', or why it was doubted. Never personal data.
alter table messages add column spam_check text;
