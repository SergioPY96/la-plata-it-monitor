set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo -u postgres psql -XqAt -v ON_ERROR_STOP=1 -d laplata_monitor_pilot <<'SQL'
SELECT json_build_object('memberships',(SELECT json_agg(json_build_object('role',r.rolname,'member',u.rolname,'inherit',m.inherit_option,'set',m.set_option,'admin',m.admin_option)) FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid JOIN pg_roles u ON u.oid=m.member WHERE r.rolname LIKE 'laplata_auth_%'),'runtime_inherit',(SELECT rolinherit FROM pg_roles WHERE rolname='lp_monitor_pilot_runtime'));
BEGIN READ ONLY;
SET LOCAL ROLE lp_monitor_pilot_runtime;
SELECT json_build_object('schema',has_schema_privilege(current_user,'monitor_auth','USAGE'),'sessions_insert',has_table_privilege(current_user,'monitor_auth.sessions','INSERT'),'sessions_select',has_table_privilege(current_user,'monitor_auth.sessions','SELECT'));
ROLLBACK;
SQL
