CREATE TABLE bookings(id TEXT PRIMARY KEY, name TEXT NOT NULL, service TEXT NOT NULL, barber TEXT NOT NULL, day TEXT NOT NULL, hour TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Agendado');
--> statement-breakpoint
CREATE UNIQUE INDEX booked_slot ON bookings(barber,day,hour) WHERE status!='Cancelado';
--> statement-breakpoint
CREATE TABLE sales(id TEXT PRIMARY KEY, booking TEXT UNIQUE REFERENCES bookings(id), day TEXT NOT NULL, stamp TEXT NOT NULL, method TEXT NOT NULL, total INTEGER NOT NULL, items TEXT NOT NULL);
