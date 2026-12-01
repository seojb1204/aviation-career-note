import pytest
from server.import_legacy_delta import draft_action

def row(value):return {'career':{'profile':{},'entries':[value]}}

def test_only_safe_draft_changes_are_selected():
    base,source,target=row('base'),row('source'),row('target')
    assert draft_action(None,source,None)=='insert'
    assert draft_action(base,source,source)=='same'
    assert draft_action(base,source,base)=='source_only_changed'
    assert draft_action(base,base,target)=='target_only_changed'
    with pytest.raises(RuntimeError,match='draft_conflict'):draft_action(base,source,target)
    with pytest.raises(RuntimeError,match='draft_conflict'):draft_action(None,source,target)
