-- Remove somente os sufixos dos registros identificados pelo seed.
CREATE FUNCTION clean_sample_label(value text) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT regexp_replace(value, ' · (Demonstração|Demo)(?=$|[[:space:][:punct:]])', '', 'gi');
$$;
DO $$
DECLARE item record; column_name text;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('users',ARRAY['name']),('people',ARRAY['name']),
    ('institution_units',ARRAY['name']),('tasks',ARRAY['title','owner_label']),
    ('calendar_events',ARRAY['title','owner_label']),('tickets',ARRAY['title','requester']),
    ('notices',ARRAY['title']),('campaigns',ARRAY['title']),
    ('audience_segments',ARRAY['name']),('academic_opportunities',ARRAY['title']),
    ('extension_partners',ARRAY['name']),('extension_projects',ARRAY['title']),
    ('person_handoffs',ARRAY['reason']),('radar_deadlines',ARRAY['title'])
  ) AS targets(table_name,columns) LOOP
    FOREACH column_name IN ARRAY item.columns LOOP
      EXECUTE format('UPDATE %I SET %I=clean_sample_label(%I) WHERE id::text LIKE ''de000000-%%''',item.table_name,column_name,column_name);
    END LOOP;
  END LOOP;
  UPDATE tasks SET owner_label=clean_sample_label(owner_label) WHERE owner_id::text LIKE 'de000000-%';
  UPDATE calendar_events SET owner_label=clean_sample_label(owner_label) WHERE owner_id::text LIKE 'de000000-%';
END $$;

CREATE FUNCTION clean_sample_json(value jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE result jsonb;
BEGIN
  CASE jsonb_typeof(value)
    WHEN 'string' THEN RETURN to_jsonb(clean_sample_label(value #>> '{}'));
    WHEN 'array' THEN SELECT COALESCE(jsonb_agg(clean_sample_json(item) ORDER BY ordinal),'[]'::jsonb) INTO result FROM jsonb_array_elements(value) WITH ORDINALITY AS items(item,ordinal); RETURN result;
    WHEN 'object' THEN SELECT COALESCE(jsonb_object_agg(key,clean_sample_json(item)),'{}'::jsonb) INTO result FROM jsonb_each(value) AS items(key,item); RETURN result;
    ELSE RETURN value;
  END CASE;
END $$;
UPDATE presentation_scenarios SET state=clean_sample_json(state);
DROP FUNCTION clean_sample_json(jsonb);
DROP FUNCTION clean_sample_label(text);
