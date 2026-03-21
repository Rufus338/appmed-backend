import 'dart:convert';
import 'package:http/http.dart' as http;

class AppMedClient {
  AppMedClient({
    required this.apiKey,
    this.baseUrl = 'https://api.appmed.example.com/api',
  });

  final String apiKey;
  final String baseUrl;

  Future<dynamic> _request(String method, String path, {Map<String, dynamic>? body}) async {
    final uri = Uri.parse('${baseUrl.replaceAll(RegExp(r'/$'), '')}$path');

    final request = http.Request(method, uri)
      ..headers.addAll({
        'Authorization': 'Bearer $apiKey',
        'Content-Type': 'application/json',
      })
      ..followRedirects = false;

    if (body != null) {
      request.body = jsonEncode(body);
    }

    final streamed = await request.send();
    final payload = await streamed.stream.bytesToString();

    if (streamed.statusCode >= 400) {
      throw Exception('AppMed API error ${streamed.statusCode}: $payload');
    }

    return payload.isEmpty ? null : jsonDecode(payload);
  }

  Future<dynamic> createPatient(Map<String, dynamic> payload) {
    return _request('POST', '/patients', body: payload);
  }

  Future<dynamic> listPatients() {
    return _request('GET', '/patients');
  }
}
