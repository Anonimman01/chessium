import React from 'react';
import {
  BarChart3,
  GraduationCap,
  Home,
  MessageSquare,
  Play,
  Puzzle,
  Search,
  Settings,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import {NavIconName} from './navigation';

interface NavIconProps {
  name: NavIconName;
  className?: string;
  strokeWidth?: number;
}

const ICON_COMPONENTS: Record<
  NavIconName,
  React.ComponentType<{className?: string; strokeWidth?: number}>
> = {
  home: Home,
  play: Play,
  learn: GraduationCap,
  puzzles: Puzzle,
  tournaments: Trophy,
  rating: BarChart3,
  analysis: Search,
  friends: Users,
  messages: MessageSquare,
  settings: Settings,
  admin: ShieldCheck,
};

export const NavIcon: React.FC<NavIconProps> = ({
  name,
  className = 'w-4 h-4',
  strokeWidth = 1.75,
}) => {
  const IconComponent = ICON_COMPONENTS[name];
  return <IconComponent className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
};
