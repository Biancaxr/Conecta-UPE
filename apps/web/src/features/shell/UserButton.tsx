import { ChevronsUpDown } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { useProfileSheet } from './profile-sheet-context';
import { useCurrentProfile } from './useCurrentProfile';

export function UserButton() {
  const profile = useCurrentProfile();
  const { setOpen } = useProfileSheet();
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          size="lg"
          onClick={(event) => setOpen(true, event.currentTarget)}
          aria-haspopup="dialog"
          tooltip="Meu perfil"
          className="data-[state=open]:bg-sidebar-accent"
        >
          <Avatar className="size-8 rounded-lg">
            <AvatarFallback className="rounded-lg bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground">
              {profile.initials}
            </AvatarFallback>
          </Avatar>
          <span className="grid flex-1 text-left leading-tight">
            <span className="truncate text-sm font-semibold text-sidebar-accent-foreground">{profile.name}</span>
            <span className="truncate text-xs">{profile.role}</span>
          </span>
          <ChevronsUpDown className="ml-auto" aria-hidden />
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
