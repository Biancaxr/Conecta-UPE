-- Atualiza exclusivamente as doze pessoas de exemplo identificadas pelo seed.
UPDATE people SET
  relationship_type=CASE WHEN right(id::text,12)::bigint>=108 THEN 'Docente' ELSE 'Discente' END,
  journey_stage='Vínculo ativo',
  course_or_department=CASE WHEN right(id::text,12)::bigint%2=0 THEN 'Sistemas de Informação' ELSE 'Administração' END,
  academic_period=CASE WHEN right(id::text,12)::bigint<108 THEN (right(id::text,12)::bigint-100)%4+2 ELSE NULL END,
  employment_status='Não informado'
WHERE id BETWEEN 'de000000-0000-4000-8000-000000000100' AND 'de000000-0000-4000-8000-000000000111';

-- Mantém também os vínculos secundários e históricos dos exemplos nos dois cursos.
UPDATE person_relationships r SET type=p.relationship_type,stage=p.journey_stage,
  course=p.course_or_department,period=p.academic_period
FROM people p WHERE r.person_id=p.id
  AND p.id BETWEEN 'de000000-0000-4000-8000-000000000100' AND 'de000000-0000-4000-8000-000000000111';

INSERT INTO academic_courses(unit_id,name) VALUES
 ('00000000-0000-0000-0000-000000000001','Sistemas de Informação'),
 ('00000000-0000-0000-0000-000000000001','Administração') ON CONFLICT DO NOTHING;
DELETE FROM academic_courses c WHERE c.unit_id='00000000-0000-0000-0000-000000000001'
 AND c.name IN ('Pedagogia','Gestão de Pessoas')
 AND NOT EXISTS(SELECT 1 FROM people p WHERE p.course_or_department=c.name)
 AND NOT EXISTS(SELECT 1 FROM person_relationships r WHERE r.course=c.name AND r.unit_id=c.unit_id)
 AND NOT EXISTS(SELECT 1 FROM extension_projects p WHERE p.course=c.name AND p.unit_id=c.unit_id);

UPDATE tasks SET title='Responder acompanhamento de aluno' WHERE id='de000000-0000-4000-8000-000000000301';
UPDATE calendar_events SET title='Encontro de alunos e professores' WHERE id='de000000-0000-4000-8000-000000000401';
UPDATE tickets SET category='Vida acadêmica' WHERE id='de000000-0000-4000-8000-000000000410';

-- Cenários já salvos na apresentação possuem uma cópia das fichas.
UPDATE presentation_scenarios s SET state=jsonb_set(s.state,'{people}',(
 SELECT jsonb_agg(CASE WHEN p.id IS NULL THEN item ELSE item || jsonb_build_object(
   'relationship_type',p.relationship_type,'journey_stage',p.journey_stage,
   'course_or_department',p.course_or_department,'academic_period',p.academic_period,
   'links',COALESCE((SELECT jsonb_agg(link || jsonb_build_object('course',p.course_or_department,'stage',p.journey_stage))
     FROM jsonb_array_elements(COALESCE(item->'links','[]'::jsonb)) link),'[]'::jsonb)) END ORDER BY ordinal)
 FROM jsonb_array_elements(s.state->'people') WITH ORDINALITY AS entries(item,ordinal)
 LEFT JOIN people p ON p.id::text=item->>'id'
   AND p.id BETWEEN 'de000000-0000-4000-8000-000000000100' AND 'de000000-0000-4000-8000-000000000111'
)) WHERE jsonb_typeof(s.state->'people')='array' AND jsonb_array_length(s.state->'people')>0;
