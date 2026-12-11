CREATE TABLE catalog (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT UNIQUE NOT NULL, price INTEGER NOT NULL CHECK(price>=0), description TEXT NOT NULL, image TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 1, stock INTEGER NOT NULL DEFAULT 0 CHECK(stock>=0), minutes INTEGER NOT NULL DEFAULT 60);
--> statement-breakpoint
CREATE TABLE orders (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, barber TEXT NOT NULL, items TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Pendente', stamp TEXT NOT NULL);
--> statement-breakpoint
ALTER TABLE sales ADD COLUMN order_id TEXT REFERENCES orders(id);
--> statement-breakpoint
CREATE UNIQUE INDEX sale_order ON sales(order_id) WHERE order_id IS NOT NULL;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN phone TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE staff (email TEXT PRIMARY KEY, salt TEXT NOT NULL, digest TEXT NOT NULL, role TEXT NOT NULL, barber TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions (token TEXT PRIMARY KEY, email TEXT NOT NULL REFERENCES staff(email), expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE login_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN minutes INTEGER NOT NULL DEFAULT 60;
--> statement-breakpoint
CREATE TRIGGER booking_overlap BEFORE INSERT ON bookings WHEN EXISTS (SELECT 1 FROM bookings b WHERE b.day=NEW.day AND b.barber=NEW.barber AND b.status!='Cancelado' AND time(b.hour)<time(NEW.hour,'+'||NEW.minutes||' minutes') AND time(NEW.hour)<time(b.hour,'+'||b.minutes||' minutes')) BEGIN SELECT RAISE(ABORT,'booking_overlap'); END;
--> statement-breakpoint
CREATE TRIGGER moved_overlap BEFORE UPDATE OF day,hour,barber ON bookings WHEN EXISTS (SELECT 1 FROM bookings b WHERE b.id!=NEW.id AND b.day=NEW.day AND b.barber=NEW.barber AND b.status!='Cancelado' AND time(b.hour)<time(NEW.hour,'+'||NEW.minutes||' minutes') AND time(NEW.hour)<time(b.hour,'+'||b.minutes||' minutes')) BEGIN SELECT RAISE(ABORT,'booking_overlap'); END;
--> statement-breakpoint
CREATE TRIGGER validate_sale BEFORE INSERT ON sales WHEN (NEW.order_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM orders WHERE id=NEW.order_id AND status='Em atendimento')) OR (NEW.booking IS NOT NULL AND NOT EXISTS(SELECT 1 FROM bookings WHERE id=NEW.booking AND status!='Cancelado')) BEGIN SELECT RAISE(ABORT,'invalid_sale'); END;
--> statement-breakpoint
CREATE TABLE cash_days (day TEXT PRIMARY KEY, opening INTEGER NOT NULL, counted INTEGER, closed TEXT);
--> statement-breakpoint
CREATE TABLE withdrawals (id TEXT PRIMARY KEY, day TEXT NOT NULL REFERENCES cash_days(day), amount INTEGER NOT NULL, reason TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE refunds (sale TEXT PRIMARY KEY REFERENCES sales(id), reason TEXT NOT NULL, stamp TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE customers (phone TEXT PRIMARY KEY, name TEXT NOT NULL);
--> statement-breakpoint
CREATE TRIGGER sale_closed BEFORE INSERT ON sales WHEN EXISTS(SELECT 1 FROM cash_days WHERE day=NEW.day AND closed IS NOT NULL) BEGIN SELECT RAISE(ABORT,'cash_closed'); END;
--> statement-breakpoint
ALTER TABLE catalog ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE orders ADD COLUMN draft TEXT;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN unit INTEGER;
