"use client";

import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";

/** Typing shows at once; `onChange`, and with it the table, follows after a short pause. */
export function SearchBox({
  label,
  placeholder,
  value,
  onChange,
}: {
  /** For screen readers. */
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [text, setText] = useState(value);
  /** The value the text was last in step with, to notice when it is changed from elsewhere ("View all"). */
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    setSynced(value);
    if (value !== text.trim()) setText(value);
  }
  useEffect(() => {
    if (text.trim() === value) return;
    const timer = setTimeout(() => onChange(text.trim()), 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <div className="relative">
      <Search aria-hidden className="absolute top-1.5 left-2 size-4 text-muted-foreground" />
      <Input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="h-7 w-44 pl-7.5 md:text-[0.8rem]"
      />
    </div>
  );
}
