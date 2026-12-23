import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { AreaSearch } from "./AreaSearch.tsx";

type Props = Parameters<typeof AreaSearch>[0];
export type Overrides = Partial<Props>;

// the search with the selection its parent keeps
export function Harness({
  onSelect,
  onClear,
  ...props
}: Overrides & Pick<Props, "index" | "areas">) {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <AreaSearch
      selected={selected}
      onSelect={(id, context) => {
        setSelected(id);
        onSelect?.(id, context);
      }}
      onClear={() => {
        setSelected(null);
        onClear?.();
      }}
      {...props}
    />
  );
}

export const field = () => screen.getByRole("combobox") as HTMLInputElement;
export const key = (name: string) => fireEvent.keyDown(field(), { key: name });
export const change = (value: string) => fireEvent.change(field(), { target: { value } });
export const focus = () => act(async () => void fireEvent.focus(field()));
