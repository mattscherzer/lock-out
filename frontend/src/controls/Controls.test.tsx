import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Button, Choice } from "./Controls.tsx";

const options = [
  { value: "a", label: "Morning" },
  { value: "b", label: "Night" },
];

it("groups the options, marks the selected one and reports changes", () => {
  const onChange = vi.fn();
  render(<Choice label="Time of day" options={options} value="a" onChange={onChange} />);
  expect(screen.getByRole("group", { name: "Time of day" })).toBeTruthy();
  expect((screen.getByLabelText("Morning") as HTMLInputElement).checked).toBe(true);
  fireEvent.click(screen.getByLabelText("Night"));
  expect(onChange).toHaveBeenCalledWith("b");
});

it("shows its label before the options and keeps one named group", () => {
  render(<Choice label="Bike value" options={options} value="b" onChange={() => {}} />);
  const group = screen.getByRole("group", { name: "Bike value" });
  expect(group.textContent?.startsWith("Bike value")).toBe(true);
  expect((screen.getByLabelText("Night") as HTMLInputElement).checked).toBe(true);
});

it("disabled button does not fire", () => {
  const onClick = vi.fn();
  render(
    <Button variant="tonal" disabled onClick={onClick}>
      Go
    </Button>,
  );
  fireEvent.click(screen.getByRole("button"));
  expect(onClick).not.toHaveBeenCalled();
});
