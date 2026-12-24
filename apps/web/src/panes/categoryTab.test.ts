import { expect, it } from "vite-plus/test";

import { gridThatFits } from "./categoryTab";

it("gives each pane of a category a readable size", () => {
  expect(gridThatFits({ width: 1184, height: 720 })).toEqual({ columns: 3, rows: 2 });
  expect(gridThatFits({ width: 1024, height: 720 })).toEqual({ columns: 2, rows: 2 });
  expect(gridThatFits({ width: 3000, height: 2000 })).toEqual({ columns: 3, rows: 2 });
  expect(gridThatFits({ width: 300, height: 200 })).toEqual({ columns: 1, rows: 1 });
});
