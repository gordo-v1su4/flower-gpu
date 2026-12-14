import { expect, test } from "bun:test";
import { createBrushField } from "../src/brushField";
import { createSettings } from "../src/settings";

test("gentle wind defaults", () => {
  const settings=createSettings();
  expect(settings.windStrength).toBe(0.4);
  expect(settings.windFlutter).toBe(0.75);
});

test("a brush stroke builds gradually, follows the hand and settles locally", () => {
  const field=createBrushField(21,21);
  const center=4*(10*21+10);
  const x=()=>field.pixels[center]!-128;
  field.stroke(0.4,0.5,0.6,0.5,1);
  expect(x()).toBe(0);
  field.step(0.01,100);
  const first=x();
  expect(first).toBeGreaterThan(0);
  field.step(0.07,100);
  expect(x()).toBeGreaterThan(first);
  expect(field.pixels[center+1]).toBe(128);
  expect(field.pixels[0]).toBe(128);
  for(let frame=0;frame<120;frame++) field.step(1/60,100);
  expect(x()).toBe(0);
  expect(field.step(1/60,100)).toBe(false);
  field.stroke(0.6,0.5,0.4,0.5,1);
  field.step(0.08,100);
  expect(x()).toBeLessThan(0);
  field.step(0.01,100,false);
  expect(x()).toBe(0);
});

test("upward gestures stay upward and are consistent across frame rates", () => {
  function sample(steps:number) {
    const field=createBrushField(21,21);
    field.stroke(0.5,0.41,0.5,0.59,1.8);
    for(let i=0;i<steps;i++) field.step(0.1/steps,100);
    return field.pixels[4*(10*21+10)+1]!;
  }
  expect(sample(6)).toBeGreaterThan(128);
  expect(sample(3)).toEqual(sample(12));
});
