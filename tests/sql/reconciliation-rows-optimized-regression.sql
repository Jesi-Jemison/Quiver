begin;
insert into public.quiver_members(member_number,name) values
 ('990098','Reconciliation Fixture');

insert into public.quiver_events(event_key,event_date,event_name) values
 ('__reconciliation_verified_event','2099-01-03','Reconciliation Verified Fixture'),
 ('__reconciliation_unverified_event','2099-01-04','Reconciliation Unverified Fixture');

insert into public.quiver_results(result_id,member_number,member_name,event_key,event_date,event_name,status,score,division,round_name,verified_arrows,verified_arrow_points,verified_ends)
values
 ('__reconciliation_verified_result','990098','Reconciliation Fixture','__reconciliation_verified_event','2099-01-03','Reconciliation Verified Fixture','Attended',31,'Recurve','Fixture Round',5,31,1),
 ('__reconciliation_unverified_result','990098','Reconciliation Fixture','__reconciliation_unverified_event','2099-01-04','Reconciliation Unverified Fixture','Attended',0,'Recurve','Fixture Round',0,0,0);

insert into public.quiver_scorecards(card_id,member_number,member_name,event_key,event_date,event_name)
values
 ('__reconciliation_verified_card','990098','Reconciliation Fixture','__reconciliation_verified_event','2099-01-03','Reconciliation Verified Fixture'),
 ('__reconciliation_unverified_card','990098','Reconciliation Fixture','__reconciliation_unverified_event','2099-01-04','Reconciliation Unverified Fixture');

insert into public.quiver_ends(end_id,card_id,member_number,round_name,end_number,arrow_1,arrow_2,arrow_3,arrow_4,arrow_5,arrow_6,verification)
values
 ('__reconciliation_verified_end','__reconciliation_verified_card','990098','Fixture Round',1,'X','10','M','2',null,'9','Verified'),
 ('__reconciliation_unverified_end','__reconciliation_unverified_card','990098','Fixture Round',1,'?','5',null,null,null,null,'Needs review');

do $$
declare valid_row record; review_row record;
begin
 select * into strict valid_row from public.quiver_reconciliation_rows() where event_key='__reconciliation_verified_event';
 if valid_row.arrows<>5 or valid_row.points<>31 or valid_row.misses<>1 or valid_row.xs<>1 or valid_row.blanks<>1
   or valid_row.unknown_marks<>0 or valid_row.unverified_ends<>0 or not valid_row.reconciled then
   raise exception 'verified reconciliation fixture mismatch: %',row_to_json(valid_row);
 end if;
 select * into strict review_row from public.quiver_reconciliation_rows() where event_key='__reconciliation_unverified_event';
 if review_row.arrows<>0 or review_row.points<>0 or review_row.unknown_marks<>1
   or review_row.unverified_ends<>1 or review_row.reconciled then
   raise exception 'unverified reconciliation fixture mismatch: %',row_to_json(review_row);
 end if;
end $$;
rollback;
