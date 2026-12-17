CREATE TABLE `site_entrances` (
	`day` text NOT NULL,
	`page` text NOT NULL,
	`source` text NOT NULL,
	`views` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`day`, `page`, `source`)
);
