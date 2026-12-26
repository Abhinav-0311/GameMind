"""The deliberately small, exact-field correction boundary."""
import copy
import json
import re


_INDEX = r'(?:0|[1-9][0-9]*)'
_PATH = re.compile(rf'(?:/quest_hooks/content/quests/{_INDEX}/dialogue_hooks/{_INDEX}'
                   rf'|/npc_archetypes/content/npcs/{_INDEX}/dialogue_triggers/{_INDEX}/(?:situation|text))\Z')


def validate_target_paths(paths, artifact=None):
    if not isinstance(paths, list) or not 1 <= len(paths) <= 2:
        raise ValueError('Select one or two exact correction fields.')
    if any(not isinstance(path, str) or not _PATH.fullmatch(path) for path in paths):
        raise ValueError('Only individual quest dialogue hooks, NPC situation labels and NPC spoken lines can be corrected.')
    if len(set(paths)) != len(paths):
        raise ValueError('Correction paths must not repeat or overlap.')
    if artifact is not None:
        for path in paths:
            try:
                value = pointer_value(artifact, path)
            except (KeyError, IndexError, TypeError):
                raise ValueError(f'Correction field is unavailable or out of range: {path}') from None
            if not isinstance(value, str):
                raise ValueError(f'Correction field must contain text: {path}')
            if path.endswith('/text'):
                npc = pointer_value(artifact, path.split('/dialogue_triggers/')[0])
                if npc.get('dialogue_hooks') != [trigger['text'] for trigger in npc['dialogue_triggers']]:
                    raise ValueError('The saved NPC hooks do not match its spoken lines in order. Revise the NPC section instead.')
                if not pointer_value(artifact, path.rsplit('/', 1)[0]).get('eligibility'):
                    raise ValueError('A spoken-line correction needs a saved dialogue eligibility rule.')
    return sorted(paths)


def pointer_value(content, path):
    for part in path.split('/')[1:]:
        content = content[int(part)] if isinstance(content, list) else content[part]
    return content


def set_pointer(content, path, value):
    parent_path, key = path.rsplit('/', 1)
    parent = pointer_value(content, parent_path)
    parent[int(key) if isinstance(parent, list) else key] = copy.deepcopy(value)


def correction_effects(path):
    if path.endswith('/situation'):
        return {'path': path.rsplit('/', 1)[0] + '/manual_test',
                'effect': 'Regenerate only this trigger’s manual test from its situation, unchanged speech and eligibility.'}
    if path.endswith('/text'):
        npc_path = path.split('/dialogue_triggers/')[0]
        return {'path': path.rsplit('/', 1)[0] + '/manual_test',
                'additional_paths': [f'{npc_path}/dialogue_hooks', f'{npc_path}/assumptions', '/npc_archetypes/warnings'],
                'effect': 'Update this line’s manual test and NPC speech mirror. Refresh only the derived creative-proposal annotation and source-reuse warnings; preserve the trigger, eligibility and repeat policy.'}
    return {'path': path.split('/dialogue_hooks/')[0] + '/assumptions',
            'effect': 'Append only the exact server-derived creative-proposal annotation if the corrected hook is not in its cited source; retain all existing assumptions.'}


def _speech_evidence(artifact, evidence):
    from app.design_agent.grounding import _mark_generated_dialogue_for_review
    frozen = {str(item['chunk_id']): item for item in evidence}
    baseline = {'npc_archetypes': copy.deepcopy(artifact['npc_archetypes'])}
    _mark_generated_dialogue_for_review(baseline, frozen)
    if baseline['npc_archetypes'] != artifact['npc_archetypes']:
        raise ValueError('The saved NPC dialogue annotations are out of sync with its cited evidence. Revise the NPC section instead.')
    return frozen


def expected_correction(before, replacements, evidence):
    from app.design_agent.contracts import DialogueTriggerMapping
    from app.design_agent.grounding import _mark_generated_dialogue_for_review, generated_quest_proposal_annotation
    validate_target_paths(list(replacements), before)
    speech_paths = [path for path in replacements if path.endswith('/text')]
    speech_evidence = _speech_evidence(before, evidence) if speech_paths else None
    expected = copy.deepcopy(before)
    for path, value in replacements.items():
        if not isinstance(value, str):
            raise ValueError('Correction replacements must be strings.')
        set_pointer(expected, path, value)
    for path in replacements:
        if path.endswith(('/situation', '/text')):
            trigger = pointer_value(expected, path.rsplit('/', 1)[0])
            mapping = DialogueTriggerMapping.model_validate(trigger)
            if path.endswith('/text') and mapping.text != trigger['text']:
                raise ValueError('A spoken-line correction must be trimmed text.')
            trigger['manual_test'] = mapping.manual_test
        else:
            quest = pointer_value(expected, path.split('/dialogue_hooks/')[0])
            annotation = generated_quest_proposal_annotation(quest, {str(item['chunk_id']): item for item in evidence})
            if annotation and annotation not in quest['assumptions']:
                quest['assumptions'].append(annotation)
    if speech_evidence is not None:
        for npc_path in {path.split('/dialogue_triggers/')[0] for path in speech_paths}:
            npc = pointer_value(expected, npc_path)
            npc['dialogue_hooks'] = [trigger['text'] for trigger in npc['dialogue_triggers']]
        # The baseline matched this exact projection, so other NPC annotations remain unchanged.
        _mark_generated_dialogue_for_review(expected, speech_evidence)
    return expected


def validate_correction_scope(before, candidate, paths, evidence):
    paths = validate_target_paths(paths, before)
    if any(pointer_value(before, path) == pointer_value(candidate, path) for path in paths):
        raise ValueError('Each selected correction field must materially change.')
    expected = expected_correction(before, {path: pointer_value(candidate, path) for path in paths}, evidence)
    canonical = lambda value: json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False)
    if canonical(candidate) != canonical(expected):
        raise ValueError('The provider changed content outside the selected correction fields and their enumerated dependent effects.')


def correction_context(artifact, paths, evidence):
    result = []
    paths = validate_target_paths(paths, artifact)
    if any(path.endswith('/text') for path in paths):
        _speech_evidence(artifact, evidence)
    for path in paths:
        is_npc = path.endswith(('/situation', '/text'))
        record = pointer_value(artifact, path.split('/dialogue_triggers/')[0] if is_npc
                               else path.split('/dialogue_hooks/')[0])
        ids = set(record.get('source_chunk_ids') or artifact[path.split('/')[1]].get('citations', []))
        if is_npc:
            trigger = pointer_value(artifact, path.rsplit('/', 1)[0])
            context = {key: record[key] for key in ('name', 'archetype', 'dialogue_style') if key in record}
            context.update({key: trigger.get(key) for key in ('text', 'eligibility', 'repeat_policy')})
            type_constraint = 'string, 1–500 characters'
            if path.endswith('/text'):
                type_constraint = 'string, 1–1000 characters'
                context['situation'] = trigger['situation']
                quest_id = trigger['eligibility'].get('quest_id')
                quest = next((item for item in artifact['quest_hooks']['content']['quests'] if item['id'] == quest_id), None)
                if quest:
                    context['linked_quest'] = {key: quest[key] for key in ('objective', 'objectives', 'reward')}
                    ids.update(quest['source_chunk_ids'])
        else:
            context = {key: record[key] for key in ('title', 'objective', 'objectives', 'reward')}
            type_constraint = 'string'
        result.append({'artifact_path': path, 'current_value': pointer_value(artifact, path),
            'type_constraint': type_constraint, 'context': context, 'dependent_effect': correction_effects(path),
            'cited_excerpts': [item for item in evidence if str(item.get('chunk_id')) in ids]})
    return result
