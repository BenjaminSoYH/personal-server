import unittest
from unittest.mock import patch

from capture import public_socket, target


class CaptureTests(unittest.TestCase):
    def test_invalid_urls(self):
        for url in ["file:///etc/passwd", "https://user@example.com", "http://localhost:8765/"]:
            with self.assertRaises(ValueError):
                target(url)

    @patch("capture.socket.socket")
    def test_private_destinations(self, sock):
        for ip in ["127.0.0.1", "192.168.0.1", "100.67.93.14", "::1", "169.254.169.254"]:
            with self.assertRaises(OSError):
                public_socket((ip, 80), 1)
        sock.assert_not_called()
