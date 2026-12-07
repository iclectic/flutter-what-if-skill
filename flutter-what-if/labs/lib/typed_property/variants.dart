import 'shared.dart';

const String experimentId = 'typed-property-search';

final Map<String, int Function(int, int, int)> variants = {
  'rounded': roundedTotal,
  'truncating': truncatingTotal,
};
