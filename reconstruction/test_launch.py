import unittest
from unittest.mock import patch
import launch


class LauncherTests(unittest.TestCase):
    def test_reopens_existing_without_taking_ownership(self):
        with (patch.object(launch, 'listening', return_value=True),
              patch.object(launch, 'ready', return_value=True),
              patch.object(launch, 'open_studio') as show,
              patch.object(launch.subprocess, 'Popen') as start):
            launch.main()
            show.assert_called_once_with()
            start.assert_not_called()

    def test_unrelated_port_is_not_opened(self):
        with (patch.object(launch, 'listening', return_value=True),
              patch.object(launch, 'ready', return_value=False),
              patch.object(launch, 'open_studio') as show,
              patch.object(launch.subprocess, 'Popen') as start):
            with self.assertRaisesRegex(SystemExit, '7835'):
                launch.main()
            show.assert_not_called()
            start.assert_not_called()

    def test_browser_failure_uses_installed_edge(self):
        with (patch.object(launch.webbrowser, 'open', return_value=False),
              patch.dict(launch.os.environ, {'ProgramFiles(x86)': 'Apps'}),
              patch.object(launch.Path, 'is_file', return_value=True),
              patch.object(launch.subprocess, 'Popen') as start):
            self.assertTrue(launch.open_studio())
            program, url = start.call_args.args[0]
            self.assertTrue(program.endswith('msedge.exe'))
            self.assertEqual(url, launch.URL)

    def test_no_open_has_no_browser_side_effects(self):
        with (patch.object(launch.sys, 'argv', ['launch.py', '--no-open']),
              patch.object(launch, 'listening', return_value=True),
              patch.object(launch, 'ready', return_value=True),
              patch.object(launch, 'open_studio') as show):
            launch.main()
            show.assert_not_called()
