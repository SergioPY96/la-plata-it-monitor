-- Independent timezone alerts; no device configuration or monitoring activation.
ALTER TABLE incidents DROP CONSTRAINT incidents_problem_type_check;
ALTER TABLE incidents ADD CONSTRAINT incidents_problem_type_check CHECK(problem_type IN ('connection','hdd','signal','recording','clock','timezone'));
ALTER TABLE notifications DROP CONSTRAINT notifications_problem_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_problem_type_check CHECK(problem_type IN ('connection','hdd','signal','recording','clock','timezone'));
