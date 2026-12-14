import argparse
from datetime import date, timedelta
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from weekly_draft import API, FEEDS, feed_items, generate, run, script_preflight, seasonal_focus, validate_episode, week_of

DAY = date(2026, 12, 14)
LEAD = "A newly dated lock bulletin changes the winter watch window."
ACTION = "Check the posted public viewing hours before you leave."
GOOD = {"weeklySignal": LEAD, "listenerDecision": ACTION, "signalDate": str(DAY), "weekOf": "2026-12-14", "title": "A new week at the locks",
        "description": "A test episode, not factual.", "script": LEAD + " " + "word " * 800 + ACTION,
        "sources": "2026-12-14 | https://greatlakes-seaway.com/en/news/"}
ITEM = {"publisher": "Great Lakes St. Lawrence Seaway", "title": "New lock notice",
        "date": str(DAY), "excerpt": "A navigation bulletin.", "url": "https://greatlakes-seaway.com/en/news/"}


def reply(draft, status="completed"):
    return json.dumps({"status": status, "output": [
        {"type": "message", "content": [{"type": "output_text", "text": json.dumps(draft)}]}]}).encode()


class WeeklyDraftTest(unittest.TestCase):
    def test_edition_freshness_and_bounds(self):
        self.assertEqual(week_of(DAY+timedelta(days=6)), DAY)
        self.assertEqual(validate_episode(GOOD, DAY), GOOD)
        for candidate in ({**GOOD,"script":"short"}, {**GOOD,"sources":"no links"}):
            with self.assertRaises(ValueError):
                validate_episode(candidate, DAY)
        with self.assertRaises(ValueError):
            validate_episode(GOOD, DAY+timedelta(days=7))

    def test_missing_or_stale_manual_draft_is_free_and_quiet(self):
        with tempfile.TemporaryDirectory() as root:
            p = Path(root)/"draft.json"
            archive = Path(root)/"episodes.json"
            archive.write_text("[]")
            args = argparse.Namespace(draft=p, allow_api=False, archive=archive)
            with patch("weekly_draft.read_url") as fetch:
                self.assertIsNone(run(args))
                p.write_text(json.dumps({**GOOD,"weekOf":"2000-01-01"}))
                self.assertIsNone(run(args))
                fetch.assert_not_called()

    def test_rss_recent_same_host_relevant_and_no_markup(self):
        def record(day, url, title):
            return f"<item><title>{title}</title><pubDate>{day} Dec 2026 12:00:00 +0000</pubDate><link>{url}</link><description>&lt;p&gt;Useful source&lt;/p&gt;</description></item>"
        xml = "<rss><channel>" + "".join([
            record("14", ITEM["url"], "A lock bulletin"),
            record("2", ITEM["url"], "Stale lock bulletin"),
            record("15", ITEM["url"], "Future lock bulletin"),
            record("14", "https://example.com/", "External lock bulletin"),
            record("14", ITEM["url"], "Charity tournament"),
        ]) + "</channel></rss>"
        rows = feed_items(xml.encode(), ITEM["publisher"], DAY)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["excerpt"], "Useful source")
        with self.assertRaises(ValueError):
            feed_items(b"<!DOCTYPE rss><rss/>", ITEM["publisher"], DAY)

    def test_single_bounded_api_request_and_local_ledger(self):
        draft = {k: GOOD[k] for k in ("title","description","script","weeklySignal","listenerDecision")}
        with patch("weekly_draft.read_url", return_value=reply({**draft,"sourceIds":[0]})) as fetch:
            result = generate([ITEM], DAY, "configured-model", "test-key")
            self.assertIn(ITEM["url"], result["sources"])
            fetch.assert_called_once()
            self.assertEqual(fetch.call_args.args, (API,))
            req = json.loads(fetch.call_args.kwargs["data"])
            self.assertFalse(req["store"])
            self.assertEqual(req["max_output_tokens"], 2500)
            self.assertNotIn("tools", req)

    def test_empty_evidence_and_bad_responses_never_make_episode(self):
        with patch("weekly_draft.read_url") as fetch:
            self.assertIsNone(generate([], DAY, "model", "key"))
            fetch.assert_not_called()
        no_news = {"title":"","description":"","script":"","weeklySignal":"","listenerDecision":"","sourceIds":[]}
        with patch("weekly_draft.read_url", return_value=reply(no_news)):
            self.assertIsNone(generate([ITEM], DAY, "model", "key"))
        for failure in (reply({**no_news,"sourceIds":[3]}), reply(no_news, "incomplete")):
            with patch("weekly_draft.read_url", return_value=failure):
                with self.assertRaises(ValueError):
                    generate([ITEM], DAY, "model", "key")


    def test_current_season_and_recent_archive_not_an_old_story(self):
        self.assertIn("layup", seasonal_focus(DAY))
        self.assertIn("reopening", seasonal_focus(date(2027, 3, 25)))
        past = {"date":"2026-12-06","title":"A previous show","description":"Other material"}
        self.assertEqual(script_preflight(GOOD, DAY, [past]), GOOD)
        for archive in ([{**past, "date": str(DAY)}], [{**past, "title": GOOD["title"]}],
                        [{**past, "description": GOOD["description"]}]):
            with self.assertRaises(ValueError):
                script_preflight(GOOD, DAY, archive)
        for bad in ({**GOOD,"weeklySignal":"A change that only exists in the metadata."},
                    {**GOOD,"listenerDecision":"An unrelated call to action that is never spoken."},
                    {**GOOD,"signalDate":"2026-12-05"}):
            with self.assertRaises(ValueError):
                script_preflight(bad, DAY, [past])
