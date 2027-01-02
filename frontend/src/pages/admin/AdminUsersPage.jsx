import React, { useCallback, useEffect, useState } from 'react';
import { Search, ShieldAlert, Users } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui';
import { DashboardLayout } from '../../components/dashboard/DashboardLayout';
import { RoleBadge } from '../../components/dashboard/OrderStatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDebounce } from '../../hooks/useDebounce';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { dashboardService } from '../../services/dashboardService';

const ROLE_OPTIONS = [
  { value: '', label: 'All Roles' },
  { value: 'admin', label: 'Admin' },
  { value: 'sales', label: 'Sales Person' },
  { value: 'user', label: 'Customer (User)' },
];

const ASSIGNABLE_ROLES = [
  { value: 'user', label: 'Customer (User)' },
  { value: 'sales', label: 'Sales Person' },
  { value: 'admin', label: 'Admin' },
];

export function AdminUsersPage() {
  useDocumentTitle('User Management — Admin');
  const { token, user: currentUser, refreshProfile } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [searchInput, setSearchInput] = useState('');
  const debouncedQuery = useDebounce(searchInput, 300);
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Role confirmation dialog state
  const [pendingChange, setPendingChange] = useState(null); // { targetUser, nextRole }
  const [updatingRole, setUpdatingRole] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await dashboardService.listUsers(
        { q: debouncedQuery, role: roleFilter, page, limit: 10 },
        { token }
      );
      setUsers(data.users || []);
      setPagination(data.pagination || { page: 1, limit: 10, total: data.total || 0, totalPages: 1 });
    } catch (err) {
      setError(err?.message || 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [token, debouncedQuery, roleFilter, page]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, roleFilter]);

  const confirmRoleChange = async () => {
    if (!pendingChange || updatingRole) return;
    setUpdatingRole(true);
    try {
      await dashboardService.updateUserRole(
        pendingChange.targetUser.id,
        pendingChange.nextRole,
        { token }
      );
      toast.success(
        'Role updated',
        `${pendingChange.targetUser.name} is now ${pendingChange.nextRole === 'sales' ? 'Sales Person' : pendingChange.nextRole}.`
      );
      setPendingChange(null);
      await loadUsers();
      if (pendingChange.targetUser.id === currentUser?.id) {
        await refreshProfile().catch(() => {});
      }
    } catch (err) {
      toast.error('Role update blocked', err?.message || 'Could not change user role.');
      setPendingChange(null);
    } finally {
      setUpdatingRole(false);
    }
  };

  return (
    <DashboardLayout
      mode="admin"
      title="User Management"
      subtitle="Search registered accounts and manage role permissions with last-admin protection."
    >
      {/* Filters */}
      <Card className="p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
        <div className="flex-1">
          <Input
            label="Search users"
            placeholder="Search by name or email..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <div className="sm:w-52">
          <Select
            label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            options={ROLE_OPTIONS}
          />
        </div>
        {(searchInput || roleFilter) && (
          <Button
            variant="ghost"
            onClick={() => {
              setSearchInput('');
              setRoleFilter('');
            }}
          >
            Clear
          </Button>
        )}
      </Card>

      {error && (
        <ErrorState
          title="Could not load users"
          message={error}
          onRetry={loadUsers}
        />
      )}

      {loading ? (
        <Card className="p-6 flex flex-col gap-4">
          {[1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className="h-12 w-full rounded-md" />
          ))}
        </Card>
      ) : !users.length ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No matching users"
          description="Try clearing your search or role filter."
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeader>User</TableHeader>
              <TableHeader>Current Role</TableHeader>
              <TableHeader>Status</TableHeader>
              <TableHeader>Joined</TableHeader>
              <TableHeader className="text-right">Change Role</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <div className="min-w-[180px]">
                    <p className="font-medium text-tide-text flex items-center gap-2">
                      {u.name}
                      {u.id === currentUser?.id && (
                        <Badge variant="neutral">You</Badge>
                      )}
                    </p>
                    <p className="text-caption text-tide-muted truncate">{u.email}</p>
                  </div>
                </TableCell>
                <TableCell>
                  <RoleBadge role={u.role} />
                </TableCell>
                <TableCell>
                  <Badge variant={u.isActive ? 'accent' : 'danger'}>
                    {u.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </TableCell>
                <TableCell className="text-caption text-tide-muted whitespace-nowrap">
                  {new Date(u.createdAt).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex justify-end min-w-[150px]">
                    <Select
                      aria-label={`Change role for ${u.name}`}
                      value={u.role}
                      options={ASSIGNABLE_ROLES}
                      onChange={(e) => {
                        const nextRole = e.target.value;
                        if (nextRole !== u.role) {
                          setPendingChange({ targetUser: u, nextRole });
                        }
                      }}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <p className="text-caption text-tide-muted">
            Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} users)
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Sensitive Role Change Confirmation Modal */}
      <Modal
        open={Boolean(pendingChange)}
        onClose={updatingRole ? undefined : () => setPendingChange(null)}
        title="Confirm Role Change"
        description="Role changes take effect immediately on the user's next backend API request."
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={updatingRole}
              onClick={() => setPendingChange(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={updatingRole}
              onClick={confirmRoleChange}
            >
              Confirm Role Change
            </Button>
          </>
        }
      >
        {pendingChange && (
          <div className="flex flex-col gap-4">
            <div className="p-3 rounded-lg bg-tide-bg border border-tide-border flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-tide-secondary shrink-0 mt-0.5" />
              <div className="text-supporting text-tide-text">
                Change <strong>{pendingChange.targetUser.name}</strong> (
                <span className="text-tide-muted">{pendingChange.targetUser.email}</span>) from{' '}
                <strong className="capitalize">{pendingChange.targetUser.role}</strong> to{' '}
                <strong className="capitalize">{pendingChange.nextRole}</strong>?
              </div>
            </div>
            {pendingChange.targetUser.role === 'admin' &&
              pendingChange.nextRole !== 'admin' && (
                <p className="text-caption text-tide-muted">
                  Server protection prevents demoting the last active administrator account.
                </p>
              )}
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
