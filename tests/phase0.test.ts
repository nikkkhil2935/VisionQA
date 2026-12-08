import { describe, expect, it } from 'vitest';
import { scenarios, render, defects, viewports } from '../fixtures/index.js';
import { metrics, calibrate } from '../evals/metrics.js';
import { parse, questions } from '../packages/judge/index.js';

describe('fixture contracts', () => {
  it('has at least 60 unique examples with half clean and grouped splits', () => {
    const rows = scenarios();
    expect(rows.length).toBeGreaterThanOrEqual(60);
    expect(new Set(rows.map(r => r.id)).size).toBe(rows.length);
    expect(rows.filter(r => r.bug === 'clean').length).toBeGreaterThanOrEqual(rows.length / 2);
    for (const row of rows) {
      expect(new Set(rows.filter(r => r.group === row.group).map(r => r.split)).size).toBe(1);
      expect(render(row)).toBe(render(row));
    }
    expect(new Set(rows.map(r => r.page)).size).toBe(5);
    expect(Object.keys(viewports)).toHaveLength(3);
    for (const bug of defects) expect(rows.some(r => r.bug === bug)).toBe(true);
  });
});
describe('metrics', () => {
  it('counts confusion matrix and missing answers separately', () => {
    expect(metrics([{ truth:true,p:.9 },{truth:false,p:.8},{truth:true,p:.1},{truth:false,p:.2},{truth:true,p:null}],.5)).toMatchObject({tp:1,fp:1,fn:1,tn:1,missing:1,precision:.5,recall:1/3});
  });
  it('refuses unsupported thresholds', () => {
    expect(calibrate([{truth:false,p:.1}])).toBeNull();
  });
});
describe('Decisions contract', () => {
  it('uses probability of yes, not confidence, and rejects missing usage', () => {
    const answers=Object.fromEntries(Object.keys(questions('a')).map(k=>[k,{type:'noul',noul:.01,confidence:.99}]));
    expect(parse({answers,usage:{total_input_tokens:100,total_output_tokens:0}}).probabilities.overlap).toBe(.01);
    expect(()=>parse({answers})).toThrow();
    expect(()=>parse({answers:{},usage:{total_input_tokens:100,total_output_tokens:0}})).toThrow();
  });
});
