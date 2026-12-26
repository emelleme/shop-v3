-- Snapshot the exact commission schedule version per attributed sale so future
-- rate adjustments never retroactively alter earned ambassador compensation.
ALTER TABLE ambassador_sales ADD COLUMN commission_schedule_version TEXT;
