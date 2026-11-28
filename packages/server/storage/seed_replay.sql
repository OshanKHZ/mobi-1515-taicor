INSERT INTO alerts (id, line, direction, stop_id, stop_name, replay_time, gap_seconds, median_seconds, proposal)
VALUES ('371-malafaia', '371', 'Praça da República', '3053O00008C0', 'Malafaia', '10:56', 725, 296,
        'No replay das 10h56, a linha 371 está há 12 minutos sem passagem registrada no Malafaia, sentido Praça da República.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO alerts (id, line, direction, stop_id, stop_name, replay_time, proposal, scope, connection_id)
VALUES ('898-809-santa-cruz', '898', 'Campo Grande', '5149O00193C9', 'Estação Santa Cruz :: Norte', '11:07',
        'Na Estação Santa Cruz — Norte, quem vem na 898 para Antônio Gomide pode continuar na 898: a próxima 809 sai em cerca de 18 minutos.',
        'connection', '898-809-santa-cruz')
ON CONFLICT (id) DO NOTHING;
