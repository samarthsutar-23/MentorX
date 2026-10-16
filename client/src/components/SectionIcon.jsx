import {
  Home,
  FolderKanban,
  Plus,
  Users,
  MessageCircle,
  User,
  Wrench,
  Heart,
  Briefcase,
  Settings,
  Bell,
  FileText,
  Share2,
  Bookmark,
  BookOpen,
  ClipboardCheck,
} from "lucide-react";

const icons = {
  home: Home,
  projects: FolderKanban,
  addProject: Plus,
  teams: Users,
  messages: MessageCircle,
  profile: User,
  skills: Wrench,
  interests: Heart,
  experience: Briefcase,
  appearance: Settings,
  notifications: Bell,
  details: FileText,
  shared: Share2,
  bookmark: Bookmark,
  research: BookOpen,
  feasibility: ClipboardCheck,
};

const iconColors = {
  home: "#3b82f6",
  projects: "#f5b400",
  addProject: "#22c55e",
  teams: "#8b5cf6",
  messages: "#06b6d4",
  profile: "#6366f1",
  skills: "#f97316",
  interests: "#ec4899",
  experience: "#7c3aed",
  appearance: "#64748b",
  notifications: "#eab308",
  details: "#0ea5e9",
  shared: "#14b8a6",
  bookmark: "#8b5cf6",
  research: "#0ea5e9",
  feasibility: "#10b981",
};

/* Filled folder */
function FilledFolder({ size }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M3 6.5C3 5.67 3.67 5 4.5 5H9L11 7H19.5C20.33 7 21 7.67 21 8.5V17.5C21 18.33 20.33 19 19.5 19H4.5C3.67 19 3 18.33 3 17.5V6.5Z"
        fill="#E5A600"
      />
      <path
        d="M3 9H21V17.5C21 18.33 20.33 19 19.5 19H4.5C3.67 19 3 18.33 3 17.5V9Z"
        fill="#FFC928"
      />
      <path
        d="M4.5 5H9L11 7H19.5C20.33 7 21 7.67 21 8.5V9H3V6.5C3 5.67 3.67 5 4.5 5H4.5Z"
        fill="#F5B400"
      />
    </svg>
  );
}

/* Filled home */
function FilledHome({ size, color }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M3 10.5L12 3L21 10.5V20C21 20.55 20.55 21 20 21H4C3.45 21 3 20.55 3 20V10.5Z"
        fill={color}
      />
      <path
        d="M9 21V14H15V21"
        fill="white"
        fillOpacity="0.9"
      />
    </svg>
  );
}

/* Filled plus */
function FilledPlus({ size, color }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="10"
        fill={color}
      />
      <path
        d="M12 7V17M7 12H17"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* Filled heart */
function FilledHeart({ size, color }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M20.8 8.7C20.8 14.2 12 20 12 20S3.2 14.2 3.2 8.7C3.2 5.9 5.3 4 8 4C9.7 4 11.2 4.9 12 6.2C12.8 4.9 14.3 4 16 4C18.7 4 20.8 5.9 20.8 8.7Z"
        fill={color}
      />
    </svg>
  );
}

/* Filled message */
function FilledMessage({ size, color }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M4 4H20C21.1 4 22 4.9 22 6V16C22 17.1 21.1 18 20 18H9L5 21V18H4C2.9 18 2 17.1 2 16V6C2 4.9 2.9 4 4 4Z"
        fill={color}
      />
      <circle cx="8" cy="11" r="1" fill="white" />
      <circle cx="12" cy="11" r="1" fill="white" />
      <circle cx="16" cy="11" r="1" fill="white" />
    </svg>
  );
}

/* Filled user */
function FilledUser({ size, color }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="8"
        r="4"
        fill={color}
      />
      <path
        d="M4 21C4.5 16.8 7.5 14 12 14C16.5 14 19.5 16.8 20 21H4Z"
        fill={color}
      />
    </svg>
  );
}

/* Filled bell */
function FilledBell({ size, color }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M18 9C18 5.7 15.8 3 12 3C8.2 3 6 5.7 6 9C6 14 4 16 4 17H20C20 16 18 14 18 9Z"
        fill={color}
      />
      <path
        d="M9 20C9.7 21.3 10.7 22 12 22C13.3 22 14.3 21.3 15 20"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function SectionIcon({
  name,
  size = 20,
  className = "",
}) {
  const Icon = icons[name] || FileText;
  const color = iconColors[name] || "#64748b";

  let icon;

  if (name === "projects") {
    icon = <FilledFolder size={size} />;
  } else if (name === "home") {
    icon = <FilledHome size={size} color={color} />;
  } else if (name === "addProject") {
    icon = <FilledPlus size={size} color={color} />;
  } else if (name === "interests") {
    icon = <FilledHeart size={size} color={color} />;
  } else if (name === "messages") {
    icon = <FilledMessage size={size} color={color} />;
  } else if (name === "profile") {
    icon = <FilledUser size={size} color={color} />;
  } else if (name === "notifications") {
    icon = <FilledBell size={size} color={color} />;
  } else {
    icon = (
      <Icon
        size={size}
        color={color}
        stroke={color}
        strokeWidth={2.5}
        aria-hidden="true"
      />
    );
  }

  return (
    <span
      className={`section-icon ${className}`}
      style={{
        "--icon-color": color,
      }}
    >
      {icon}
    </span>
  );
}
