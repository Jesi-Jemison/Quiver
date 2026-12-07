import test from "node:test";
import assert from "node:assert/strict";
import {rgbPreview,promotionPreview,performancePreview} from "../rgb-performance-preview.mjs";
test("RGB highest degraded result, category separation and future exclusion",()=>{
 const rows=[{memberId:"a",categoryKey:"recurve",date:"2026-10-06",rating:80,eligible:true},{memberId:"a",categoryKey:"recurve",date:"2026-12-06",rating:70,eligible:true},{memberId:"b",categoryKey:"recurve",date:"2026-12-06",rating:77,eligible:true},{memberId:"a",categoryKey:"compound",date:"2026-12-06",rating:90,eligible:true},{memberId:"b",categoryKey:"recurve",date:"2026-12-07",rating:100,eligible:true}];
 const r=rgbPreview(rows,"2026-12-06");assert.equal(r.length,3);assert.equal(r[0].memberId,"b");assert.equal(r[1].sourceRating,80);assert.equal(r[2].previewPlace,1);
});
test("promotion thresholds are advisory and boundary-specific",()=>{assert.equal(promotionPreview(3,40).recommendedDivision,null);assert.equal(promotionPreview(3,40.01).recommendedDivision,2);assert.equal(promotionPreview(2,65).recommendedDivision,1);assert.equal(promotionPreview(2,null).status,"missing-rating");});
test("first positive attendance, frequency and sparse ratings",()=>{const r=performancePreview([{eventId:"a",date:"2026-01-01",score:0},{eventId:"b",date:"2026-01-08",score:100,rating:40},{eventId:"c",date:"2026-01-15",score:100,rating:42}],{from:"2026-01-01",to:"2026-01-31"});assert.equal(r.firstShoot,"2026-01-08");assert.equal(r.attendedEvents,2);assert.equal(r.meanGapDays,7);assert.equal(r.ratingSD,null);assert.equal(r.improvementRatingPoints,null);});
test("outliers are flagged not removed",()=>{const r=performancePreview([40,41,39,40,42,100].map((rating,i)=>({eventId:String(i),date:"2026-01-0"+(i+1),score:100,rating})),{from:"2026-01-01",to:"2026-01-31"});assert.deepEqual(r.outlierEventIds,["5"]);assert.equal(r.ratedCount,6);});
