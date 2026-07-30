const ds = new (require('typeorm').DataSource)({
  type:'postgres',host:'ep-plain-rice-a2sb5v9x-pooler.eu-central-1.aws.neon.tech',
  port:5432,username:'neondb_owner',password:'npg_EA9MIfFu3xbm',database:'neondb',
  ssl:{rejectUnauthorized:false}
});
ds.initialize().then(() =>
  ds.query('SELECT code, "serviceConcerne", "prixHT" FROM tarif WHERE user_id = 11 AND type = \'CONSULTATION_SPECIALISEE\' ORDER BY code')
).then(r => {
  console.log("Tarifs spéciaux pour l'établissement #11:\n");
  r.forEach(c => console.log(c.code, '|', (c.serviceConcerne || '(vide)'), '|', c.prixHT, 'FC'));
  return ds.destroy();
}).then(() => process.exit(0))
.catch(e => { console.error(e.message); process.exit(1); });
