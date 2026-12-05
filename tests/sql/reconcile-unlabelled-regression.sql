begin;
insert into public.quiver_members(member_number,name) values ('972001','Recon A'),('972002','Recon B');
insert into public.quiver_events(event_key,event_date,event_name) values ('__recon_event','2026-01-04','Recon fixture');
insert into public.quiver_results(result_id,event_key,member_number,member_name,event_date,event_name,round_name,score,status,rating,scorecard_url) values
 ('__recon_r1','__recon_event','972001','Recon A','2026-01-04','Recon fixture','Newcastle',24,'Attended','0','https://archersdiary.com/ViewScoresheet.aspx?eid=rc&aid=1'),
 ('__recon_r2a','__recon_event','972002','Recon B','2026-01-04','Recon fixture','Newcastle',24,'Attended','0','https://archersdiary.com/ViewScoresheet.aspx?eid=rc&aid=2'),
 ('__recon_r2b','__recon_event','972002','Recon B','2026-01-04','Recon fixture','WA 70/720',24,'Attended','0','https://archersdiary.com/ViewScoresheet.aspx?eid=rc&aid=3');
insert into public.quiver_scorecards(card_id,member_number,member_name,event_key,event_date,event_name,scorecard_url,link_method) values
 ('__recon_c1','972001','Recon A','__recon_event','2026-01-04','Recon fixture','https://archersdiary.com/ViewScoresheet.aspx?eid=rc&aid=1','fixture'),
 ('__recon_c2','972002','Recon B','__recon_event','2026-01-04','Recon fixture','https://archersdiary.com/ViewScoresheet.aspx?eid=rc&aid=2','fixture');
insert into public.quiver_ends(end_id,card_id,member_number,round_name,end_number,arrow_1,arrow_2,arrow_3,verification) values
 ('__recon_e1','__recon_c1','972001','Unlabelled round',1,'9','8','7','Verified'),
 ('__recon_e2','__recon_c2','972002','Unlabelled round',1,'9','8','7','Verified');
do $$ declare a int; b int; begin
 -- One named round: the unlabelled card joins the result (one group, with result and card).
 select count(*) into a from public.quiver_reconciliation_rows() where member_number='972001' and result_count=1 and card_count=1;
 if a <> 1 then raise exception 'Unlabelled card did not match its single named result (% groups)', a; end if;
 if (select count(*) from public.quiver_reconciliation_rows() where member_number='972001') <> 1 then raise exception 'Split groups remain'; end if;
 -- Two named rounds: ambiguous, so the card stays unmatched (card-only group plus result groups).
 select count(*) into b from public.quiver_reconciliation_rows() where member_number='972002' and card_count=1 and result_count=0;
 if b <> 1 then raise exception 'Ambiguous card was matched (% card-only groups)', b; end if;
end $$;
rollback;
