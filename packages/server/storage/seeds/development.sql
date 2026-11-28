INSERT INTO alerts (id, line, direction, stop_id, stop_name, observed_time, gap_seconds, median_seconds, proposal, evidence)
VALUES ('371-malafaia', '371', 'Praça da República', '3053O00008C0', 'Malafaia', '10:56', 725, 296, '',
        '{"id":"371-malafaia","line":"371","as_of":"2026-01-03T10:56:00-03:00","shape":"n2a4",
          "stop_id":"3053O00008C0","stop_name":"Malafaia","direction":"Praça da República",
          "passages":[1767445898,1767445926,1767446489,1767446490,1767447117,1767447823,1767447835],
          "gap_seconds":725,"passage_count":7,"median_seconds":296,"gps_age_seconds":8}')
ON CONFLICT (id) DO NOTHING;
