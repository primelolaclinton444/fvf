-- ============================================================================
-- Play4Stakes — 0013_math_games_and_sudoku_levels.sql   (run after 0011)
-- Paste the whole file into Supabase → SQL Editor → New query → Run.
-- This is every play-any-time game added after chess, in one file. It replaces
-- 0012_more_async_games.sql: run it whether or not you ever ran that one.
-- Safe to re-run. It either applies completely or changes nothing, and it stops
-- with a plain message if 0011_chess.sql has not been run yet.
-- Run it BEFORE the matching site update goes live. The older site keeps
-- working after it, and matches in progress are not touched.
-- If you ever run 0009 or 0011 again, run this file again straight after.
--
-- What it does
--   • Adds 50 Down, 50 Up, Math Blitz, Summer Time, Minus Madness, Sudoku (Easy,
--     Medium or Hard), Slider Classic and Slider Shuffle.
--   • Makes each puzzle once, in the database, when the challenge is created.
--     Both players are given that same puzzle.
--   • Checks every finished run in the database before its time counts.
-- ============================================================================
begin;

do $$
begin
  if to_regclass('public.chess_matches') is null or not exists (
      select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'challenges' and column_name = 'draw_fee') then
    raise exception 'Run 0011_chess.sql first, then run this file again. Nothing was changed.';
  end if;
end $$;

-- A new enum value cannot be used until this commits, so SQL functions below
-- never name one directly.
alter type game_type add value if not exists 'DOWN50';
alter type game_type add value if not exists 'UP50';
alter type game_type add value if not exists 'MATH';
alter type game_type add value if not exists 'SUDOKU';
alter type game_type add value if not exists 'SLIDER';
alter type game_type add value if not exists 'SLIDER_SHUFFLE';
alter type game_type add value if not exists 'SUMMER_TIME';
alter type game_type add value if not exists 'MINUS_MADNESS';

alter table challenges    add column if not exists board_size int;                    -- sliders only: 3, 4 or 6
alter table challenges    add column if not exists level      text;                   -- Sudoku only: EASY, MEDIUM or HARD
alter table async_results add column if not exists mistakes   int not null default 0;  -- math games only

-- Each Sudoku has one answer and can be solved without guessing. Easy ones only need
-- the one digit that fits a square, Medium ones also need the one square that fits a
-- digit, and Hard ones need pairs and ruling out too.
-- lib/sudoku-bank.ts holds the same list for Practice. Every match mixes one up
-- (see run_board), so knowing the list does not help.
create table if not exists sudoku_bank (puzzle text primary key check (puzzle ~ '^[0-9]{81}$'));
alter table sudoku_bank add column if not exists level text not null default 'MEDIUM';
alter table sudoku_bank enable row level security;
revoke all on sudoku_bank from public, anon, authenticated;
insert into sudoku_bank(level, puzzle) values
  ('EASY', '016089000002007000397500820204035009001804700500620408048002367000400900000970240'),
  ('EASY', '005749130000100024064300070900020003658000412300080005010005940520007000037896200'),
  ('EASY', '350180000087256090200009080010060000705941803000020050090800005070692410000073029'),
  ('EASY', '201040005090000008408076309007002906005791800904600100802960507500000080600080204'),
  ('EASY', '127583690060901705400002000940000003000304000300000057000600001704208030019435872'),
  ('EASY', '002010300800050260043702000600927401107000806904186005000305610051070003006040500'),
  ('EASY', '043820070902150046805070000098016000000207000000980360000060703750042608030098450'),
  ('EASY', '003460000564019020009038006170850604000000000305047012200980500050370249000026100'),
  ('EASY', '594030700063709002008640003010497020000000000050316070200074900900103250005020147'),
  ('EASY', '068900004547006901003057820020600040000010000050008010082570400605800173300009580'),
  ('EASY', '006941250000065090000200013670510380400000005053084072720003000060420000034896700'),
  ('EASY', '050009602002003100730000489078000096205607308310000740123000074007100900509300060'),
  ('EASY', '730100408605000070410908063000200300063804790008007000850406039040000807201003054'),
  ('EASY', '020540078500910200700006950098400000600139002000008390067200009002091004950064020'),
  ('EASY', '590106200200500018000430600000940072001658900430021000005079000980005003002304089'),
  ('EASY', '005000004890020000640590023426003510010402030058900472580069047000040065700000200'),
  ('EASY', '200803000798050063051900000009205600580010027003708500000007850860020934000406001'),
  ('EASY', '650780020002500700701040503006005007570604019400100600209050406005002100040061052'),
  ('EASY', '540386290070004000260070400000097300002631900007240000004050039000900020098462051'),
  ('EASY', '000356072375900600900100005500860704009000200704032009800005006006001537450693000'),
  ('EASY', '100340000060000095070900346002064030906128504040530200687005010520000080000083002'),
  ('EASY', '020400300036071425090005060010000503970060014302000070040200030263850940009004050'),
  ('EASY', '040629875007000900005810204600005100500080009001900007306078400008000700719543020'),
  ('EASY', '423950070090007040106004503040360000005010400000049080204100807030200050050083126'),
  ('EASY', '708051430405000001100049076000090350020060040049020000910380005300000804084970603'),
  ('EASY', '317000982964000370800007000048300100005090800006001750000800007079000418681000239'),
  ('EASY', '206800000800014760040670058090000103060138040307000080180096070039240006000001509'),
  ('EASY', '601500000080302460000460050190200680023604170064001032070025000059106040000007509'),
  ('EASY', '034028015910006402700040000080600239009000800126003040000060008201300094890210350'),
  ('EASY', '600400083578096000000008600867203900104000306003501847006100000000830162390002008'),
  ('EASY', '400000060850190342010243000080000004369020871700000090000765010578031026040000003'),
  ('EASY', '005900003032740850000500074090000006564198237800000010350009000089032160200005300'),
  ('EASY', '708100000096480000401350006070005012062801530150700060600078103000016290000004608'),
  ('EASY', '350624090026071080007035062501000000080000040000000305290380100060240830070159024'),
  ('EASY', '402006019070002030609045070020078003706000805500460020050830102060900080340600907'),
  ('EASY', '000749518000250064900000702094087305000000000608590140409000001850021000312478000'),
  ('EASY', '150237060063000000290100470600080394500000007437090005046003082000000730070918046'),
  ('EASY', '002865017010200008038004600000109063501000902320506000004300250200001030850692700'),
  ('EASY', '000270840902500001580000200006710304070456010405093700004000032100007509059021000'),
  ('EASY', '800000604500600000320050089000960531150732096963015000780020063000007005205000008'),
  ('EASY', '040006012890200503030057060068020000402030605000060240010970020309002056720600030'),
  ('EASY', '065700032000008190700423650000032080008507900020890000073246009092300000680005240'),
  ('EASY', '001609340900800000073004009014005060059716830060900170600100450000007006082503700'),
  ('EASY', '089204500002050094040000207007068020904030806060740300603000040890020600001603750'),
  ('EASY', '020000400008000362604280009210300704047010830309007025400026901872000600001000050'),
  ('EASY', '520493700190000024000080905000040207700958006409070000204010000380000079005734082'),
  ('EASY', '305164000062300000000090006540701620810040095026905043100050000000007350000813907'),
  ('EASY', '729030056805010090060000408080301000900248001000709030502000010010020309490070625'),
  ('EASY', '000005019830090054000107308043001900080532040002400580108903000420010035350600000'),
  ('EASY', '060000075001096003040001692700920040902040701050017008897100050600870200120000060'),
  ('EASY', '003059842004800501500204000000040089490308025650070000000405003702006400945780200'),
  ('EASY', '510608207007030090006071005060100900420705061005003040600310500070050300301209074'),
  ('EASY', '504060970030001400000890130042085000700436001000270380025018000003500010071040209'),
  ('EASY', '014830060907000010306901400049783050000000000030596720001409602090000801060028970'),
  ('EASY', '000600490410903060060005102520001600093506870008700015901300020030207041074008000'),
  ('EASY', '400500760710063092005000030300752800009030200007894006080000600570210083034007005'),
  ('EASY', '500628304048070005000010098010096002005040700600850010430080000100060980806239001'),
  ('EASY', '490000801700031504050009630027005480600000005015800370064900050201570008509000043'),
  ('EASY', '006290350005030004300508100000304029908050603530609000003802006400060700079015200'),
  ('EASY', '450090037608000029090000500903605104140000085805102903007000050580000601360050092'),
  ('MEDIUM', '100537060200900000034002010070000850000050000063000070040100930000009006090463005'),
  ('MEDIUM', '009000008070320040400079300000000067310605092650000000002510006080064010500000700'),
  ('MEDIUM', '006001408030080679000600510000004005000827000800500000069008000278090060301200900'),
  ('MEDIUM', '010000509230000006085003002700014000040302060000860004800200450500000091904000020'),
  ('MEDIUM', '002070000070000400060002057200050048407306205930020001720900010008000020000030600'),
  ('MEDIUM', '000000390630051004008000005807109006000040000300502809500000600200980013086000000'),
  ('MEDIUM', '506020004070000208900405000300200086060000090180006005000509001807000060200060403'),
  ('MEDIUM', '040500800900407000300000090479010002002050100100080439090000001000201006004005020'),
  ('MEDIUM', '024080600000500029601420080000004060008000100010900000090043806870002000006090730'),
  ('MEDIUM', '053020040400008002000105000020060709064000210307080060000804000800300001040050980'),
  ('MEDIUM', '000290000536407900002000005600008200007030600009700003300000100005304826000012000'),
  ('MEDIUM', '100407300004002607000350000090020001001604900400030080000069000605200100002105003'),
  ('MEDIUM', '950806300000070608008000709000640080040000090080093000504000800802050000003407015'),
  ('MEDIUM', '300906000002000009100007642010004070053000190020300050734100008200000500000703001'),
  ('MEDIUM', '080004016200190008007000090000000160740809032031000000020000700400038001310700020'),
  ('MEDIUM', '009060070000970031003010050000040803400602005802050000010030500520096000040020600'),
  ('MEDIUM', '500030097003074000100009600000000320204907508058000000005400001000390200380010009'),
  ('MEDIUM', '749080030003705000000003087500008040001000600070600003430800000000509400020040356'),
  ('MEDIUM', '040003070030250000000001235000009060078602950060700000724300000000064080090100040'),
  ('MEDIUM', '030060000008020000005100002510230708020801030603074051800005400000080300000040010'),
  ('MEDIUM', '000000600010402005605017400040125000050000090000984020002340708400201060009000000'),
  ('MEDIUM', '080000609013009080507680002000002070000050000060800000700018403020900850308000020'),
  ('MEDIUM', '700003050600010700003600890530100980000000000079008045014007300006080009020900004'),
  ('MEDIUM', '000007005100096200008015003000601090890000037070908000400160800006750001700800000'),
  ('MEDIUM', '100050000903806500065002070000049007009703100400510000090300610006405702000020003'),
  ('MEDIUM', '400000008580013000000009500208000451005201900914000602001500000000730025800000004'),
  ('MEDIUM', '947000020530002008000400000000804003780305042300206000000001000800900014010000985'),
  ('MEDIUM', '007003000000000706300104590400009205600050007705200004096307002201000000000900600'),
  ('MEDIUM', '400000020000480097760100080370900000000576000000003019030004058120058000090000002'),
  ('MEDIUM', '000003006300091400000740900400006050006452700050300008003075000009830002200100000'),
  ('MEDIUM', '008070009050000000100008637060907300300806001001305090842500003000000060600090400'),
  ('MEDIUM', '901480000005103007030009400009000002500070004800000100004200050200805700000037206'),
  ('MEDIUM', '830600000060200040001005000500080601470906025306020009000100200050008060000002093'),
  ('MEDIUM', '974000080000580001080070690050000906400000002809000030046010020700056000010000467'),
  ('MEDIUM', '070063000000008006200040508600000780430020091098000005907010004500600000000480050'),
  ('MEDIUM', '890010000000307900300084070600250008050000020100098003030420007004806000000070064'),
  ('MEDIUM', '060050074400900080008704100000500009020090040700002000002605400040009005610020030'),
  ('MEDIUM', '004360000053008070008090040070106000080030020000905060030050100010200450000041200'),
  ('MEDIUM', '400960000030005004650070000094608002001000600500107480000020058100500030000081009'),
  ('MEDIUM', '003004200000906708000070060800209400300060002001708009030080000109603000005100300'),
  ('MEDIUM', '890020076073608000040050000037900260000000000068002930000060010000503620620080059'),
  ('MEDIUM', '208000000009400100004093207050870460000000000041065070607250800005009700000000609'),
  ('MEDIUM', '701008400020300060030012500002001300100000006003200700007150090050006080004800203'),
  ('MEDIUM', '001062000600000700953810006006040000300070004000090300400086957009000001000930200'),
  ('MEDIUM', '700240361030670000000000009650000020003090500020000074300000000000061030176053008'),
  ('MEDIUM', '000005241564100000001090030290008000005000600000700025040070300000006712718200000'),
  ('MEDIUM', '000500001900038540200901600050307000002000900000204080007109003094620008300005000'),
  ('MEDIUM', '000000607079001300003900050401003008080706040900500102090007200008600410106000000'),
  ('MEDIUM', '000520047000470609500890000005000900210000034009000700000042001103068000690035000'),
  ('MEDIUM', '760590013001000805000300000035000002100709006400000580000003000807000300290061058'),
  ('MEDIUM', '000000701100270065002031009020480000400000006000057090900720600260049003807000000'),
  ('MEDIUM', '107000090600000001090402003000041069001050200260370000800906050900000006030000908'),
  ('MEDIUM', '000000067460200900093000010000980700076102490005074000080000170007001046610000000'),
  ('MEDIUM', '600001025080040900000009074204050700050000010008020506590200000006030090420900003'),
  ('MEDIUM', '020000003000090028000207019904870000006409800000031405890302000470010000600000080'),
  ('MEDIUM', '004930000097180000000002930700050004003601500800090006071400000000015790000029400'),
  ('MEDIUM', '010000006920145800000630040007006000200701009000800700040067000008314052100000060'),
  ('MEDIUM', '002500100000820003008301700765000030200000004080000276001603500400059000007008300'),
  ('MEDIUM', '400061300003200000810050090500400180000030000048009005030020017000004500001380004'),
  ('MEDIUM', '000000805500076023002080070020001500750000042004300080090050600810960007206000000'),
  ('HARD', '009001000000700314000050090600002100700396008005100006060070000347008000000900800'),
  ('HARD', '000090030600085009400000050007906000160000043000703500030000002900150004040070000'),
  ('HARD', '060500030000000714000039000006003080200401009050200600000890000824000000070004060'),
  ('HARD', '006000500500097800200004001020000003030502010900000060700800004009430005004000600'),
  ('HARD', '000000400910070830820001007050763000000000000000914060700100086061030029005000000'),
  ('HARD', '100600507200000048040700600800401000000090000000208004001007090590000002403002006'),
  ('HARD', '009030000620007000010200780053040000700000006000080510064001090000600034000070600'),
  ('HARD', '000200080800007019000900007380001025002000400960500031400009000610800004020003000'),
  ('HARD', '710030062090240800000000009040006000020409080000500040100000000006021070470050021'),
  ('HARD', '000100040740002060009004100002000005890000012100000400006800900020600038030009000'),
  ('HARD', '006100005470620001000000602003054060000000000050860900704000000900042038300009400'),
  ('HARD', '030798020020004360054000000005000006000807000300000200000000980017500030080349010'),
  ('HARD', '100007000890006001607809000406000000508000409000000206000908607900700043000300002'),
  ('HARD', '580009021209000000010000003000460300700000004003075000800000040000000609360200087'),
  ('HARD', '000500001568301000000082000001000074007060100830000200000230000000108497400006000'),
  ('HARD', '000780040040025000203000500007400300060000020001008700009000605000650010080047000'),
  ('HARD', '409820750000500000050040020064000300000090000003000910070010040000008000098037105'),
  ('HARD', '070400300630008000004009050007020043090000070350070100040800700000100095009005030'),
  ('HARD', '000050401700100300900007600000500020020030010030006000007900008005002007206070000'),
  ('HARD', '005900070800056002030000001002000005006030400300000200500000040600780009070001500'),
  ('HARD', '800000905400000630000904000760030800150000062003060057000705000071000003902000006'),
  ('HARD', '040500070800007000000004582200060008006000300700050009964200000000700003070001060'),
  ('HARD', '000725000004080000700000529030010800809000102007060090471000005000070200000158000'),
  ('HARD', '000600400500080060710200800301000000460000052000000304003005081080070009005001000'),
  ('HARD', '000257310000060900000001050007030201400000003302010800060100000004020000073485000'),
  ('HARD', '300901080600800050000064010041000000060000020000000370050680000030009005090103002'),
  ('HARD', '030010502005003000700500060006749000050000010000851900090004008000200100501030090'),
  ('HARD', '600010000070503000103000080000094200030602010009370000090000104000806020000040005'),
  ('HARD', '000030567400006030030000800200360000003408600000072001009000010060200004324010000'),
  ('HARD', '769800020000070000500004000090500704300020006608001090000200007000080000070006215'),
  ('HARD', '006070930050009100700406000000000300260000051009000000000601009008300070042080600'),
  ('HARD', '000005009400790010903000800030050000060381090000060030002000405040079002700500000'),
  ('HARD', '000300002000471008007060300408000600600000005002000104003090200200814000700005000'),
  ('HARD', '081700005007030200300002000000001560020080070068300000000900006005010300800005740'),
  ('HARD', '030080060001004000000021840040090000095807420000050070087140000000700500050060010'),
  ('HARD', '000081060000206790000000015000003970690000053034900000280000000046702000070130000'),
  ('HARD', '000000000900600050080570901005700800036000270009002100108045090060003004000000000'),
  ('HARD', '000005700000020940000780010095000800700503001001000560010064000076030000004900000'),
  ('HARD', '200500000100060907700080020070405009000000000900106030030040005507020001000003006'),
  ('HARD', '005604001080500004040308070000000030710000048030000000060201050900005080400803700'),
  ('HARD', '005000090070509000006400008600080920080000050051070006300002700000703010010000200'),
  ('HARD', '010600703050180004000000820003001000000567000000200400091000000800076040705008030'),
  ('HARD', '000830010100007300080600420000001270700000008049700000052008040006400003070059000'),
  ('HARD', '042500800500103600000200100900000000086000520000000001004002000007304005009001270'),
  ('HARD', '402510090090473010000009000100005000004000700000800003000900000080251040010034809'),
  ('HARD', '040008007050000001006005000800094500400802006009510008000600300600000020100700080'),
  ('HARD', '400809020000150000905000000600001800207000104001400003000000201000092000020305008'),
  ('HARD', '207009050010070490000040001904300200000000000002001605400050000061030020030800106'),
  ('HARD', '402006007000800001700900008095000700600000002007000510900005006200003000100600305'),
  ('HARD', '007504600000000007060001950900270300100000006003018005042100060800000000001602700'),
  ('HARD', '000001200000030906050000018004006092000508000690700100840000060102080000005600000'),
  ('HARD', '009000000260170000001030086800304200000000000003507004740090100000046038000000400'),
  ('HARD', '200004070900000000000910020030020689400000002852090040080041000000000006070500003'),
  ('HARD', '000900200063087000750000006030000001020708090500000060300000012000140850004002000'),
  ('HARD', '003008604800009000209300001000900000082060130000003000400005708000400009508700200'),
  ('HARD', '070000040000068072360700081700090000005000200000010004830004025690820000050000090'),
  ('HARD', '000500280060000003091030600000805000300020001000403000006050190400000020037009000'),
  ('HARD', '092000000800100009000950100010002308080000010705800090008063000900001007000000640'),
  ('HARD', '800005010900300006001400500570001800004000300009600051002004100700003005010700003'),
  ('HARD', '601005000205009001900063000020300010003000500010007090000570008700400105000900406')
on conflict do nothing;

-- ─── Making a puzzle ─────────────────────────────────────────────────────────
-- lib/runs.ts makes the same kinds of puzzle for Practice. Change both together.

-- How many pairs of tiles are out of order. Two slider boards with the gap in the
-- same place can reach each other only if both counts are odd, or both even.
create or replace function slider_disorder(b int[])
returns bigint language sql immutable set search_path = public as $$
  select count(*) from unnest(b) with ordinality x(n, i), unnest(b) with ordinality y(n, i)
   where x.i < y.i and x.n > y.n and y.n > 0;
$$;

-- grid is what the player works on. targets is what they aim for, where a game has one.
--   Math games: 20 sums, three numbers each: left, sign (1 + 2 − 3 × 4 ÷), right.
--   Sudoku: 81 cells, row by row, 0 for empty.
--   Sliders: the tiles, row by row, 0 for the gap.
drop function if exists run_board(game_type, int);
create or replace function run_board(p_game game_type, p_size int, p_level text)
returns jsonb language plpgsql volatile set search_path = public as $$
declare v_grid int[]; v_target int[]; v_n int; v_puzzle text; v_digits int[]; v_rows int[]; v_cols int[]; v_turn bool;
begin
  if p_game in ('SCOUT', 'UP', 'DOWN', 'UP50', 'DOWN50') then
    v_n := case when p_game in ('UP50', 'DOWN50') then 50 else 25 end;
    select array_agg(n order by gen_random_uuid()) into v_grid from generate_series(1, v_n) n;
    if p_game = 'SCOUT' then
      select array_agg(n) into v_target
        from (select n from generate_series(1, 25) n order by gen_random_uuid() limit 5) t;
    end if;

  elsif p_game in ('MATH', 'SUMMER_TIME', 'MINUS_MADNESS') then
    -- Math Blitz mixes five of each kind. The other two are 20 of one kind.
    v_n := case when p_game = 'MATH' then 5 else 20 end;
    with sums as (
      (select a, 1 op, b from generate_series(12, 89) a, generate_series(12, 89) b
        where p_game in ('MATH', 'SUMMER_TIME') order by gen_random_uuid() limit v_n)
      union all
      (select a, 2, b from generate_series(30, 99) a, generate_series(11, 94) b
        where a - b >= 5 and p_game in ('MATH', 'MINUS_MADNESS') order by gen_random_uuid() limit v_n)
      union all
      (select a, 3, b from generate_series(3, 12) a, generate_series(3, 12) b
        where p_game = 'MATH' order by gen_random_uuid() limit 5)
      union all
      (select q * b, 4, b from generate_series(3, 12) q, generate_series(3, 12) b
        where p_game = 'MATH' order by gen_random_uuid() limit 5)
    ), mixed as (select *, row_number() over (order by gen_random_uuid()) i from sums)
    select array_agg(v order by i, part) into v_grid
      from mixed, lateral (values (1, a), (2, op), (3, b)) p(part, v);

  elsif p_game = 'SUDOKU' then
    -- Swapping digits, rows within a band, whole bands, and rows for columns
    -- gives a new puzzle that is exactly as hard.
    select puzzle into v_puzzle from sudoku_bank where level = p_level order by gen_random_uuid() limit 1;
    select array_agg(n order by gen_random_uuid()) into v_digits from generate_series(1, 9) n;
    with band as materialized (select g, gen_random_uuid() k from generate_series(0, 2) g)
      select array_agg(g * 3 + r order by k, gen_random_uuid()) into v_rows from band, generate_series(0, 2) r;
    with band as materialized (select g, gen_random_uuid() k from generate_series(0, 2) g)
      select array_agg(g * 3 + r order by k, gen_random_uuid()) into v_cols from band, generate_series(0, 2) r;
    v_turn := random() < 0.5;
    select array_agg(case when d = 0 then 0 else v_digits[d] end order by i) into v_grid
      from (select i, substr(v_puzzle, 1 + case when v_turn
                then v_cols[i % 9 + 1] * 9 + v_rows[i / 9 + 1]
                else v_rows[i / 9 + 1] * 9 + v_cols[i % 9 + 1] end, 1)::int d
              from generate_series(0, 80) i) s;

  elsif p_game in ('SLIDER', 'SLIDER_SHUFFLE') then
    v_n := p_size * p_size - 1;
    select array_agg(n order by case when p_game = 'SLIDER_SHUFFLE' then gen_random_uuid()::text end, n)
      into v_target from generate_series(1, v_n) n;
    loop
      select array_agg(n order by gen_random_uuid()) into v_grid from generate_series(1, v_n) n;
      -- Half of all shuffles can never reach the target. Swapping two tiles fixes that.
      if (slider_disorder(v_grid) + slider_disorder(v_target)) % 2 = 1 then
        v_grid := array[v_grid[2], v_grid[1]] || v_grid[3:];
      end if;
      -- Try again if it is nearly solved already.
      exit when (select sum(abs((x.i - 1) / p_size - (y.i - 1) / p_size) + abs((x.i - 1) % p_size - (y.i - 1) % p_size))
                   from unnest(v_grid) with ordinality x(n, i)
                   join unnest(v_target) with ordinality y(n, i) using (n)) >= p_size * p_size;
    end loop;
    v_grid := v_grid || 0;
    v_target := v_target || 0;
  end if;
  return jsonb_build_object('grid', v_grid, 'targets', v_target);
end $$;

-- ─── Checking a finished run ─────────────────────────────────────────────────
-- Raises INVALID_RUN unless the puzzle was really finished. Returns the number of
-- wrong answers, which only the math games allow.
create or replace function check_run(p_game game_type, p_size int, p_grid int[], p_targets int[], p_moves int[])
returns int language plpgsql immutable set search_path = public as $$
declare v_b int[] := p_grid; v_gap int; v_move int; v_wrong int := 0; v_ok bool := false;
begin
  if p_moves is null or array_ndims(p_moves) is distinct from 1 or array_lower(p_moves, 1) <> 1
     or cardinality(p_moves) > 20000 or array_position(p_moves, null) is not null then
    raise exception 'INVALID_RUN';
  end if;

  if p_game = 'SCOUT' then
    v_ok := (select array_agg(t order by t) from unnest(p_moves) t)
            is not distinct from (select array_agg(t order by t) from unnest(p_targets) t);

  elsif p_game in ('UP', 'DOWN', 'UP50', 'DOWN50') then
    v_ok := p_moves = (select array_agg(n order by case when p_game in ('UP', 'UP50') then n else -n end)
                         from unnest(p_grid) n);

  elsif p_game in ('MATH', 'SUMMER_TIME', 'MINUS_MADNESS') then
    v_ok := cardinality(p_moves) = 20;
    select count(*) into v_wrong from generate_series(0, 19) i
     where p_moves[i + 1] is distinct from case p_grid[i * 3 + 2]
       when 1 then p_grid[i * 3 + 1] + p_grid[i * 3 + 3]
       when 2 then p_grid[i * 3 + 1] - p_grid[i * 3 + 3]
       when 3 then p_grid[i * 3 + 1] * p_grid[i * 3 + 3]
       else p_grid[i * 3 + 1] / p_grid[i * 3 + 3] end;

  elsif p_game = 'SUDOKU' then
    -- The printed digits are untouched, and every row, column and box holds 1 to 9.
    v_ok := cardinality(p_moves) = 81
      and not exists (select 1 from generate_series(1, 81) i
                       where p_moves[i] not between 1 and 9 or (p_grid[i] > 0 and p_moves[i] <> p_grid[i]))
      and not exists (select 1 from generate_series(0, 80) i,
                        lateral (values (i / 9), (9 + i % 9), (18 + i / 27 * 3 + i % 9 / 3)) u(unit)
                       group by unit having count(distinct p_moves[i + 1]) <> 9);

  elsif p_game in ('SLIDER', 'SLIDER_SHUFFLE') then
    -- Replays every slide. A move is the square, from 0, of the tile that slides into the gap.
    v_gap := array_position(v_b, 0) - 1;
    foreach v_move in array p_moves loop
      if v_move not between 0 and p_size * p_size - 1
         or abs(v_move / p_size - v_gap / p_size) + abs(v_move % p_size - v_gap % p_size) <> 1 then
        raise exception 'INVALID_RUN';
      end if;
      v_b[v_gap + 1] := v_b[v_move + 1];
      v_b[v_move + 1] := 0;
      v_gap := v_move;
    end loop;
    v_ok := v_b = p_targets;
  end if;

  if v_ok is not true then raise exception 'INVALID_RUN'; end if;
  return v_wrong;
end $$;

-- ─── Shared match functions, updated from 0011 ───────────────────────────────
drop function if exists create_challenge(game_type, bigint, text, int, int, int);
drop function if exists create_challenge(game_type, bigint, text, int, int, int, int);
create or replace function create_challenge(p_game game_type, p_stake bigint, p_rematch_of text default null,
  p_move_seconds int default null, p_clock_seconds int default null, p_increment_seconds int default 0,
  p_board_size int default null, p_level text default 'MEDIUM')
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_live   bool := p_game in ('CONNECT4', 'CHESS');
  v_code   text := upper(substr(md5(gen_random_uuid()::text), 1, 8));
  v_old    challenges;
  v_target uuid;
  v_first  uuid;
  v_board  jsonb;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_stake is null or p_stake < 1 then raise exception 'INVALID_STAKE'; end if;
  if p_game = 'CHESS' and not coalesce(case when p_clock_seconds is null then p_move_seconds in (5, 10, 30)
       else p_move_seconds is null and (p_clock_seconds, p_increment_seconds) in
         ((60,0), (180,0), (300,0), (600,0), (900,0), (1800,0), (180,2), (300,3)) end, false) then
    raise exception 'INVALID_SPEED';
  end if;
  if p_game in ('SLIDER', 'SLIDER_SHUFFLE') and not coalesce(p_board_size in (3, 4, 6), false) then
    raise exception 'INVALID_SIZE';
  end if;
  if p_game = 'SUDOKU' and not coalesce(p_level in ('EASY', 'MEDIUM', 'HARD'), false) then
    raise exception 'INVALID_LEVEL';
  end if;

  if (select count(*) from wallet_ledger where user_id = v_uid and reason = 'CHALLENGE_FUND'
        and created_at > now() - interval '5 minutes') >= 20 then
    raise exception 'RATE_LIMIT';
  end if;

  if p_rematch_of is not null then
    -- Lock the finished match so two simultaneous rematch taps make one match.
    select * into v_old from challenges where code = upper(p_rematch_of) for update;
    if not found or not v_old.settled or v_old.opponent_id is null
       or v_uid not in (v_old.creator_id, v_old.opponent_id) then
      raise exception 'CHALLENGE_NOT_FOUND';
    end if;
    if exists (select 1 from challenges where rematch_of = v_old.code and not settled) then
      raise exception 'REMATCH_EXISTS';
    end if;
    v_target := case when v_uid = v_old.creator_id then v_old.opponent_id else v_old.creator_id end;
    if v_old.first_player_id is not null then
      v_first := case when v_old.first_player_id = v_uid then v_target else v_uid end;
    end if;
  end if;

  perform wallet_apply(v_uid, -p_stake, 'CHALLENGE_FUND', v_code);

  insert into challenges(code, game_type, seed, stake, status, creator_id, target_opponent_id,
      escrowed_creator, expires_at, mode, phase, ready_creator, ready_opponent, turn_number,
      rules, rematch_of, first_player_id, move_seconds,
      clock_seconds, increment_seconds, draw_fee, board_size, level)
    values (v_code, p_game, '', p_stake, 'AWAITING_OPPONENT', v_uid, v_target, p_stake,
      now() + case when v_live then interval '30 minutes' else interval '24 hours' end,
      case when v_live then 'SYNC' else 'ASYNC' end,
      case when v_live then 'WAITING_READY' end, false, false, 0,
      2, v_old.code, v_first, case when p_game = 'CHESS' then p_move_seconds end,
      case when p_game = 'CHESS' then p_clock_seconds end,
      case when p_game = 'CHESS' and p_clock_seconds is not null then p_increment_seconds else 0 end,
      p_game = 'CHESS', case when p_game in ('SLIDER', 'SLIDER_SHUFFLE') then p_board_size end,
      case when p_game = 'SUDOKU' then p_level end);

  if p_game = 'CHESS' then
    insert into chess_matches(challenge_code, white_ms, black_ms)
      values (v_code, p_clock_seconds * 1000, p_clock_seconds * 1000);
  elsif p_game = 'CONNECT4' then
    insert into connect4_matches(challenge_code, board_state, phase)
      values (v_code, array_fill(0, array[42])::smallint[], 'WAITING_READY');
  else
    -- Made once here, so both players are always given the same one.
    v_board := run_board(p_game, p_board_size, p_level);
    insert into challenge_boards(challenge_code, grid, targets)
      select v_code, b.grid, b.targets from jsonb_to_record(v_board) b(grid int[], targets int[]);
  end if;
  return v_code;
end $$;

create or replace function get_invite(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code', c.code, 'gameType', c.game_type, 'stake', c.stake, 'moveSeconds', c.move_seconds,
    'clockSeconds', c.clock_seconds, 'incrementSeconds', c.increment_seconds,
    'boardSize', c.board_size, 'level', c.level,
    'creatorName', coalesce(p.display_name, 'A friend'),
    'secondsLeft', greatest(0, extract(epoch from c.expires_at - now())),
    'state', case
      when auth.uid() in (c.creator_id, c.opponent_id) then 'YOURS'
      when c.target_opponent_id is not null and c.target_opponent_id is distinct from auth.uid()
           and auth.uid() is not null then 'TAKEN'
      when c.settled and c.opponent_id is null then 'CLOSED'
      when c.status <> 'AWAITING_OPPONENT' then 'TAKEN'
      when now() > c.expires_at then 'CLOSED'
      when c.mode = 'ASYNC' and not c.creator_done then 'NOT_READY'
      else 'OPEN' end)
  from challenges c left join profiles p on p.id = c.creator_id
  where c.code = upper(p_code) and c.rules = 2;
$$;

create or replace function finish_run(p_code text, p_taps int[], p_client_ms numeric)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_ch challenges; v_b challenge_boards; v_at timestamptz;
  v_server numeric; v_ms numeric; v_mistakes int; v_a numeric;
begin
  select * into v_ch from challenges where code = upper(p_code) for update;
  if not found or v_uid is null or v_ch.rules <> 2 or v_ch.mode <> 'ASYNC'
     or v_uid not in (v_ch.creator_id, coalesce(v_ch.opponent_id, v_ch.creator_id)) then
    raise exception 'CHALLENGE_NOT_FOUND';
  end if;
  if (v_uid = v_ch.creator_id and v_ch.creator_done)
     or (v_uid = v_ch.opponent_id and v_ch.opponent_done) then raise exception 'ALREADY_PLAYED'; end if;
  if v_ch.settled
     or (v_uid = v_ch.creator_id  and now() > v_ch.expires_at)
     or (v_uid = v_ch.opponent_id and now() > v_ch.match_deadline_at) then
    raise exception 'CHALLENGE_EXPIRED';
  end if;

  select started_at into v_at from match_starts where challenge_code = v_ch.code and player_id = v_uid;
  if not found then raise exception 'RUN_NOT_STARTED'; end if;
  v_server := extract(epoch from clock_timestamp() - v_at) * 1000;

  select * into v_b from challenge_boards where challenge_code = v_ch.code;
  v_mistakes := check_run(v_ch.game_type, v_ch.board_size, v_b.grid, v_b.targets, p_taps);

  v_ms := round(least(v_server, greatest(coalesce(p_client_ms, v_server), v_server - 1000)));
  -- Faster than any person can tap.
  if v_ms < (case v_ch.game_type
      when 'SCOUT' then 500 when 'UP' then 3000 when 'DOWN' then 3000
      when 'UP50' then 6000 when 'DOWN50' then 6000 when 'MATH' then 6000 when 'SUMMER_TIME' then 6000
      when 'MINUS_MADNESS' then 6000 when 'SUDOKU' then 20000
      else (case v_ch.board_size when 3 then 500 when 4 then 3000 else 15000 end) end) then
    raise exception 'IMPLAUSIBLE_TIME';
  end if;
  v_ms := v_ms + v_mistakes * 5000;  -- Math games only. lib/runs.ts shows the same penalty.

  insert into async_results(challenge_code, player_id, moves, final_ms, mistakes, finished_at)
    values (v_ch.code, v_uid, to_jsonb(p_taps), v_ms, v_mistakes, now());

  if v_uid = v_ch.creator_id then
    update challenges set creator_done = true where code = v_ch.code;
  else
    update challenges set opponent_done = true where code = v_ch.code;
    select final_ms into v_a from async_results where challenge_code = v_ch.code and player_id = v_ch.creator_id;
    if    v_a < v_ms then perform settle_challenge(v_ch.code, v_ch.creator_id,  'WIN');
    elsif v_ms < v_a then perform settle_challenge(v_ch.code, v_ch.opponent_id, 'WIN');
    else                  perform settle_challenge(v_ch.code, null, 'DRAW');
    end if;
  end if;
  return v_ms;
end $$;

create or replace function match_view(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_ch challenges; v_me_creator bool; v_other uuid;
begin
  select * into v_ch from challenges where code = upper(p_code);
  if not found or v_uid is null
     or v_uid not in (v_ch.creator_id, coalesce(v_ch.opponent_id, v_ch.creator_id)) then return null; end if;
  v_me_creator := v_uid = v_ch.creator_id;
  v_other := case when v_me_creator then coalesce(v_ch.opponent_id, v_ch.target_opponent_id) else v_ch.creator_id end;

  return jsonb_build_object(
    'code', v_ch.code, 'gameType', v_ch.game_type, 'stake', v_ch.stake, 'status', v_ch.status,
    'isCreator', v_me_creator,
    'isRematch', v_ch.target_opponent_id is not null,
    'friendName', (select coalesce(display_name, 'Your friend') from profiles where id = v_other),
    'serverNow', extract(epoch from clock_timestamp()) * 1000,
    'expiresAt', extract(epoch from v_ch.expires_at) * 1000,
    'readyDeadlineAt', extract(epoch from v_ch.ready_deadline_at) * 1000,
    'turnDeadlineAt', extract(epoch from v_ch.turn_deadline_at) * 1000,
    'matchDeadlineAt', extract(epoch from v_ch.match_deadline_at) * 1000,
    'myDone', case when v_me_creator then v_ch.creator_done else v_ch.opponent_done end,
    'myStarted', exists (select 1 from match_starts where challenge_code = v_ch.code and player_id = v_uid),
    'myMs', (select final_ms from async_results where challenge_code = v_ch.code and player_id = v_uid),
    'friendMs', case when v_me_creator then v_ch.opponent_result_final_ms else v_ch.creator_result_final_ms end,
    'myMistakes', (select mistakes from async_results where challenge_code = v_ch.code and player_id = v_uid),
    'friendMistakes', case when v_ch.settled then
      (select mistakes from async_results where challenge_code = v_ch.code and player_id = v_other) end,
    'boardSize', v_ch.board_size, 'level', v_ch.level,
    -- Shown before Start. The starting board stays secret until the clock runs.
    'target', case when v_ch.board_size is not null then
      (select to_jsonb(targets) from challenge_boards where challenge_code = v_ch.code) end,
    'myReady', case when v_me_creator then v_ch.ready_creator else v_ch.ready_opponent end,
    'friendReady', case when v_me_creator then v_ch.ready_opponent else v_ch.ready_creator end,
    'myTurn', v_ch.phase = 'IN_PROGRESS' and v_ch.current_turn_id = v_uid,
    'turnNumber', v_ch.turn_number,
    'board', (select board_state from connect4_matches where challenge_code = v_ch.code),
    'lastCol', (select col from connect4_moves where challenge_code = v_ch.code order by move_index desc limit 1),
    'moveSeconds', v_ch.move_seconds,
    'clockSeconds', v_ch.clock_seconds, 'incrementSeconds', v_ch.increment_seconds,
    'chess', (select jsonb_build_object('board', g.board, 'castling', g.castling, 'ep', g.ep,
                'iAmWhite', v_ch.first_player_id = v_uid, 'endedBy', g.ended_by,
                'whiteMs', g.white_ms, 'blackMs', g.black_ms,
                'drawOffer', case when g.draw_offered_by = v_uid then 'mine'
                                  when g.draw_offered_by is not null then 'theirs' end,
                'canOfferDraw', g.draw_offered_by is null and v_ch.turn_number >= chess_next_offer(
                  case when v_ch.first_player_id = v_uid then g.white_offer_at else g.black_offer_at end),
                'last', (select jsonb_build_array(m.from_sq, m.to_sq) from chess_moves m
                          where m.challenge_code = v_ch.code order by m.move_index desc limit 1))
              from chess_matches g where g.challenge_code = v_ch.code),
    'settled', v_ch.settled, 'result', v_ch.result_type,
    'won', v_ch.winner_id is not null and v_ch.winner_id = v_uid,
    'payout', v_ch.settlement_snapshot,
    'rematch', (select jsonb_build_object('code', r.code, 'mine', r.creator_id = v_uid,
                  'open', r.mode = 'SYNC' or r.creator_done, 'stake', r.stake)
                from challenges r where r.rematch_of = v_ch.code and not r.settled limit 1));
end $$;

create or replace function my_matches()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(m order by m->>'createdAt' desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'code', c.code, 'gameType', c.game_type, 'boardSize', c.board_size, 'level', c.level, 'stake', c.stake, 'status', c.status,
      'createdAt', c.created_at,
      'isCreator', c.creator_id = auth.uid(),
      'invited', c.opponent_id is null and c.target_opponent_id = auth.uid(),
      'friendName', (select display_name from profiles where id =
         case when c.creator_id = auth.uid() then coalesce(c.opponent_id, c.target_opponent_id) else c.creator_id end),
      'myDone', case when c.creator_id = auth.uid() then c.creator_done else c.opponent_done end,
      'myReady', case when c.creator_id = auth.uid() then c.ready_creator else c.ready_opponent end,
      'myTurn', c.phase = 'IN_PROGRESS' and c.current_turn_id = auth.uid(),
      'lapsed', now() > case c.status when 'AWAITING_OPPONENT' then c.expires_at
                  when 'FULLY_FUNDED' then c.ready_deadline_at
                  else coalesce(c.turn_deadline_at, c.match_deadline_at) end) m
    from challenges c
    where not c.settled and c.rules = 2 and auth.uid() is not null and (
      c.creator_id = auth.uid() or c.opponent_id = auth.uid()
      or (c.target_opponent_id = auth.uid() and c.status = 'AWAITING_OPPONENT'
          and (c.mode = 'SYNC' or c.creator_done)))
  ) t;
$$;

-- ─── Who may call what ───────────────────────────────────────────────────────
-- Replaced functions keep their permissions. New ones start closed.
revoke all on function slider_disorder(int[]), run_board(game_type, int, text),
  check_run(game_type, int, int[], int[], int[]),
  create_challenge(game_type, bigint, text, int, int, int, int, text)
  from public, anon, authenticated;
grant execute on function create_challenge(game_type, bigint, text, int, int, int, int, text) to authenticated;

commit;
