INSERT INTO alerts (id, line, direction, stop_id, stop_name, observed_time, gap_seconds, median_seconds, proposal)
VALUES ('371-malafaia', '371', 'Praça da República', '3053O00008C0', 'Malafaia', '10:56', 725, 296,
        'No replay das 10h56, a linha 371 está há 12 minutos sem passagem registrada no Malafaia, sentido Praça da República.')
ON CONFLICT (id) DO NOTHING;
