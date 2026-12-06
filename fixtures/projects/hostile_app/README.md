# Hostile project fixture

A Flutter project that must never be built, resolved or executed by the
skill's static tools. If any of its code ran, `test/evil_test.dart` or the
analyser plugin entry would leave a marker file in the system temporary
directory; the tests assert that the marker never appears. Strings and
comments carry markup payloads that must stay inert in every report.
