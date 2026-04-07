import 'dart:convert';
import 'package:http/http.dart' as http;

class AppMedClient {
  final String apiKey;
  final String baseUrl;

  AppMedClient(
      {required this.apiKey, this.baseUrl = 'https://api.mediqora.org/api'});

  Future<dynamic> _request(String method, String path,
      {Map<String, dynamic>? payload}) async {
    final uri = Uri.parse('$baseUrl$path');
    final headers = {
      'Authorization': 'Bearer $apiKey',
      'Content-Type': 'application/json',
    };

    http.Response response;
    if (method == 'POST') {
      response = await http.post(uri,
          headers: headers, body: jsonEncode(payload ?? {}));
    } else {
      response = await http.get(uri, headers: headers);
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw Exception('AppMed API error: ${response.statusCode}');
    }

    return jsonDecode(response.body);
  }

  Future<dynamic> createPatient(Map<String, dynamic> payload) {
    return _request('POST', '/patients', payload: payload);
  }
}
