'use client';

import { ChevronDown, Menu } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { Avatar } from '@/components/atoms/Avatar';
import { Button } from '@/components/atoms/Button';
import { Select } from '@/components/atoms/Select';
import { cn } from '@/lib/utils/cn';
import { NotificationBell } from './NotificationBell';
import type { TopBarProps } from './topBar.types';

export function TopBar({
  title: _title,
  onMenuClick,
  branchSwitcher,
  user,
  userMenuItems = [],
  actions,
  notificationsHref,
  role = null,
  className,
}: TopBarProps) {
  return (
    <header
      className={cn(
        'border-border bg-surface/95 page-gutter sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b backdrop-blur-sm',
        className,
      )}
      style={{ boxShadow: 'none' }}
    >
      {onMenuClick && (
        <Button
          variant="ghost"
          size="icon"
          className="-ms-2 lg:hidden"
          aria-label="Open navigation"
          onClick={onMenuClick}
        >
          <Menu />
        </Button>
      )}

      {/* 2026-12-03: the header search box was removed for all roles — it
          was not in the PRD and was not a universal search, just a shortcut
          that pushed one list page's ?q= filter. List pages keep their own
          search/filters (e.g. ApplicantsTable). */}
      {/* Spacer pushes right-side items to the end */}
      <div className="flex-1" />

      {/* Right-side: branch switcher + notifications + user */}
      {branchSwitcher && (
        <Select
          aria-label="Active branch"
          size="sm"
          wrapperClassName="w-auto max-w-44 sm:max-w-56"
          value={branchSwitcher.value}
          onChange={(event) => branchSwitcher.onChange(event.target.value)}
          options={branchSwitcher.branches.map((branch) => ({
            value: branch.id,
            label: branch.name,
          }))}
        />
      )}

      <div className="flex items-center gap-1">
        {actions}

        {/* Notification bell */}
        <NotificationBell viewAllHref={notificationsHref} role={role} />
      </div>

      {user && (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              id="account-menu-trigger"
              className="hover:bg-surface-muted focus-visible:focus-ring flex items-center gap-2 rounded-xl p-1 pr-2 transition-colors"
              aria-label={`Account menu for ${user.name}`}
            >
              <Avatar name={user.name} src={user.avatarUrl} size="sm" />
              <span className="hidden text-start md:grid">
                <span className="text-fg max-w-40 truncate text-sm leading-tight font-semibold">
                  {user.name}
                </span>
                <span className="text-fg-muted text-xs leading-tight">{user.role}</span>
              </span>
              <ChevronDown className="text-fg-muted hidden size-4 md:block" aria-hidden="true" />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={8}
              aria-labelledby="account-menu-trigger"
              className="border-border bg-surface shadow-popover z-40 min-w-52 rounded-xl border p-1"
            >
              <div className="border-border mb-1 border-b px-3 py-2.5 md:hidden">
                <p className="text-fg truncate text-sm font-semibold">{user.name}</p>
                <p className="text-fg-muted text-xs">{user.role}</p>
              </div>
              {userMenuItems.map((item) => {
                const Icon = item.icon;
                return (
                  <DropdownMenu.Item
                    key={item.label}
                    onSelect={item.onSelect}
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors outline-none select-none',
                      'data-[highlighted]:bg-surface-muted',
                      item.tone === 'danger' ? 'text-danger' : 'text-fg',
                    )}
                  >
                    {Icon && <Icon className="size-4 shrink-0" aria-hidden="true" />}
                    {item.label}
                  </DropdownMenu.Item>
                );
              })}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
    </header>
  );
}
