import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MonthYear } from "./index";
import type { MonthYearValue } from "./index";

afterEach(cleanup);

const EMPTY: MonthYearValue = { month: "", year: "" };

describe("MonthYear", () => {
  it("exposes month and year controls with labels inside a labelled fieldset", () => {
    render(
      <MonthYear
        legend="Début"
        monthLabel="Mois"
        yearLabel="Année"
        value={EMPTY}
        onChange={() => {}}
        maxYear={2024}
      />,
    );

    expect(screen.getByRole("group", { name: "Début" })).toBeInTheDocument();
    expect(screen.getByLabelText("Mois")).toBeInTheDocument();
    expect(screen.getByLabelText("Année")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "janvier" })).toHaveAttribute("value", "01");
    expect(screen.getByRole("option", { name: "décembre" })).toHaveAttribute("value", "12");
  });

  it("proposes the configured year range, descending", () => {
    render(
      <MonthYear
        legend="Fin"
        monthLabel="Mois"
        yearLabel="Année"
        value={EMPTY}
        onChange={() => {}}
        maxYear={2024}
      />,
    );

    const years = within(screen.getByLabelText("Année"))
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(years[0]).toBe("Année");
    expect(years[1]).toBe("2024");
    expect(years.at(-1)).toBe("1960");
  });

  it("is reachable with the keyboard and reports changes", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <MonthYear
        legend="Début"
        monthLabel="Mois"
        yearLabel="Année"
        value={{ month: "03", year: "2022" }}
        onChange={onChange}
        maxYear={2024}
      />,
    );
    const month = screen.getByLabelText("Mois");
    const year = screen.getByLabelText("Année");

    await user.tab();
    expect(month).toHaveFocus();
    await user.tab();
    expect(year).toHaveFocus();

    await user.selectOptions(month, "04");
    expect(onChange).toHaveBeenCalledWith({ month: "04", year: "2022" });

    await user.selectOptions(year, "2021");
    expect(onChange).toHaveBeenCalledWith({ month: "03", year: "2021" });
  });

  it("disables both selects when asked", () => {
    render(
      <MonthYear
        legend="Fin"
        monthLabel="Mois"
        yearLabel="Année"
        value={EMPTY}
        onChange={() => {}}
        disabled
      />,
    );

    expect(screen.getByLabelText("Mois")).toBeDisabled();
    expect(screen.getByLabelText("Année")).toBeDisabled();
  });
});
