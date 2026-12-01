const GenericDao = require('rfr')('core/generic-dao.js');

class UsuarioDao extends GenericDao {

  constructor() {
    super('usuario');
  }

  buscar(id) {

    const sql = `
      select u.id_usuario as id, u.nome, u.email, u.senha, u.id_origem_detalhe,
        u.id_usuario_cargo, uc.id_usuario_origem, u.id_usuario_status, u.url_nomeacao,
        array_remove(array_agg(upue.id_unidade_escolar), null) as unidade_escolar_permissao,
        array_remove(array_agg(usc.id_contrato), null) as contrato_permissao
      from usuario u
      join usuario_cargo uc on uc.id_usuario_cargo = u.id_usuario_cargo
      left join usuario_prestador_unidade_escolar upue on upue.id_usuario = u.id_usuario
      left join usuario_sme_contrato usc on usc.id_usuario = u.id_usuario
      where u.id_usuario = $1
      group by 1,2,3,4,5,6,7,8,9`;

    return this.queryFindOne(sql, [id]);

  }

  comboPorOrigem(idUsuarioOrigem) {

    const sql = `
      select u.id_usuario as id, u.nome, u.email
      from usuario u
      join usuario_status us on us.id_usuario_status = u.id_usuario_status
      join usuario_cargo uc on uc.id_usuario_cargo = u.id_usuario_cargo
      join usuario_origem uo on uo.id_usuario_origem = uc.id_usuario_origem
      where uo.id_usuario_origem = $1 and us.flag_pode_logar
      order by u.nome`;

    return this.queryFindAll(sql, [idUsuarioOrigem]);

  }

  comboContratoPorUsuarioSME(idUsuario) {

    const sql = `
      select c.id_contrato as id, c.descricao, c.codigo
      from usuario_sme_contrato usc
      join contrato c using (id_contrato)
      where usc.id_usuario = $1 
      order by substring(c.codigo from '([0-9]+)')::bigint asc, c.codigo`;

    return this.queryFindAll(sql, [idUsuario]);

  }

  insertContratoUsuarioSME(idUsuario, idContrato, _transaction) {

    const sql = `
      insert into usuario_sme_contrato (id_usuario, id_contrato)
      values ($1, $2)`;

    return this.query(sql, [idUsuario, idContrato], _transaction);

  }

  removerContratoUsuarioSME(idUsuario, _transaction) {

    const sql = `
      delete from usuario_sme_contrato 
      where id_usuario = $1`;

    return this.query(sql, [idUsuario], _transaction);

  }

  findDetalhadoByEmail(email, _transaction) {

    const sql = `
      select u.id_usuario as id, u.nome, u.email, u.senha, u.id_origem_detalhe, u.id_usuario_status,
        json_build_object('id', uc.id_usuario_cargo, 'descricao', uc.descricao) as usuario_cargo, us.flag_pode_logar, 
        json_build_object('id', uo.id_usuario_origem, 'descricao', uo.descricao, 'codigo', uo.codigo) as usuario_origem
      from usuario u
      join usuario_cargo uc on uc.id_usuario_cargo = u.id_usuario_cargo
      join usuario_origem uo on uo.id_usuario_origem = uc.id_usuario_origem
      join usuario_status us on us.id_usuario_status = u.id_usuario_status
      where unaccent(lower(u.email)) = unaccent(lower(trim($1)))`;

    return this.queryFindOne(sql, [email], _transaction);

  }

  buscarDetalhesPorEmails(emails) {
    const sql = `
      select u.id_usuario as id, u.nome, u.email, u.senha, u.id_origem_detalhe, u.id_usuario_status,
        json_build_object('id', uc.id_usuario_cargo, 'descricao', uc.descricao) as usuario_cargo, us.flag_pode_logar,
        json_build_object('id', uo.id_usuario_origem, 'descricao', uo.descricao, 'codigo', uo.codigo) as usuario_origem
      from usuario u
      join usuario_cargo uc on uc.id_usuario_cargo = u.id_usuario_cargo
      join usuario_origem uo on uo.id_usuario_origem = uc.id_usuario_origem
      join usuario_status us on us.id_usuario_status = u.id_usuario_status
      where unaccent(lower(trim(u.email))) = any($1::text[])`;

    return this.queryFindAll(sql, [emails]);
  }

  findDetalhadoById(id) {

    const sql = `
      select u.id_usuario as id, u.nome, u.email, u.senha, u.id_origem_detalhe,
        json_build_object('id', uc.id_usuario_cargo, 'descricao', uc.descricao) as usuario_cargo,
        json_build_object('id', uo.id_usuario_origem, 'descricao', uo.descricao, 'codigo', uo.codigo) as usuario_origem
      from usuario u
      join usuario_cargo uc on uc.id_usuario_cargo = u.id_usuario_cargo
      join usuario_origem uo on uo.id_usuario_origem = uc.id_usuario_origem
      join usuario_status us on us.id_usuario_status = u.id_usuario_status
      where u.id_usuario = $1 and us.flag_pode_logar`;

    return this.queryFindOne(sql, [id]);

  }

  datatable(nome, email, idUsuarioCargo, idOrigemDetalheList, idUsuarioOrigemList, idContratoList, length, start, idUsuarioStatusList) {

    const sql = `
      select count(u.*) over() as records_total, u.id_usuario as id, u.nome, u.email,
        json_build_object('descricao', us.descricao, 'classe_label', us.classe_label) as usuario_status,
        json_build_object('descricao', uo.descricao, 'codigo', uo.codigo) as usuario_origem,
        json_build_object('descricao', uc.descricao) as usuario_cargo
      from usuario u
      join usuario_status us on us.id_usuario_status = u.id_usuario_status
      join usuario_cargo uc on uc.id_usuario_cargo = u.id_usuario_cargo
      join usuario_origem uo on uo.id_usuario_origem = uc.id_usuario_origem
      where case when $1::text is null then true else u.nome ilike ('%' || $1::text || '%') end
        and case when $2::text is null then true else trim(lower(u.email)) = trim(lower($2::text)) end
        and case when $3::int is null then true else u.id_usuario_cargo = $3::int end
        and case when $4::int[] is null then true else u.id_origem_detalhe = any($4::int[]) end
        and uo.id_usuario_origem = any($5::int[])
        and case when $6::int[] is null or uo.codigo <> 'ue' then true else 
          exists (
            select 1
            from contrato_unidade_escolar cue
            where cue.id_unidade_escolar = u.id_origem_detalhe
              and cue.id_contrato = any($6::int[])
          ) end
        and case when $9::int[] is null then true else u.id_usuario_status = any($9::int[]) end
      order by u.nome limit $7 offset $8`;

    return this.queryFindAll(sql, [nome, email, idUsuarioCargo, idOrigemDetalheList, idUsuarioOrigemList, idContratoList, length, start, idUsuarioStatusList]);

  }

  exportar(nome, email, idUsuarioCargo, idOrigemDetalheList, idUsuarioOrigemList, idContratoList, idUsuarioStatusList) {

    const sql = `
      select
        uo.id_usuario_origem as id_origem,
        case 
          when uo.codigo = 'dre' then dr.descricao
          when uo.codigo = 'ue' then ue.codigo
          else null 
        end as origem_chave,
        u.nome,
        u.email,
        case 
          when u.id_usuario_cargo = 5 then 'FT'
          when u.id_usuario_cargo = 6 then 'FS'
          when u.id_usuario_cargo = 3 then 'R'
          else null 
        end as cargo_ue,
        u.url_nomeacao
      from usuario u
      join usuario_status us on us.id_usuario_status = u.id_usuario_status
      join usuario_cargo uc on uc.id_usuario_cargo = u.id_usuario_cargo
      join usuario_origem uo on uo.id_usuario_origem = uc.id_usuario_origem
      left join unidade_escolar ue on ue.id_unidade_escolar = u.id_origem_detalhe and uo.codigo = 'ue'
      left join diretoria_regional dr on dr.id_diretoria_regional = u.id_origem_detalhe and uo.codigo = 'dre'
      where case when $1::text is null then true else u.nome ilike ('%' || $1::text || '%') end
        and case when $2::text is null then true else trim(lower(u.email)) = trim(lower($2::text)) end
        and case when $3::int is null then true else u.id_usuario_cargo = $3::int end
        and case when $4::int[] is null then true else u.id_origem_detalhe = any($4::int[]) end
        and uo.id_usuario_origem = any($5::int[])
        and case when $6::int[] is null or uo.codigo <> 'ue' then true else 
          exists (
            select 1
            from contrato_unidade_escolar cue
            where cue.id_unidade_escolar = u.id_origem_detalhe
              and cue.id_contrato = any($6::int[])
          ) end
        and case when $7::int[] is null then true else u.id_usuario_status = any($7::int[]) end
      order by u.nome`;

    return this.queryFindAll(sql, [nome, email, idUsuarioCargo, idOrigemDetalheList, idUsuarioOrigemList, idContratoList, idUsuarioStatusList]);

  }

  insert(nome, email, hashSenha, idUsuarioStatus, idUsuarioCargo, idOrigemDetalhe, urlNomeacao, _transaction) {

    const sql = `
      insert into usuario (nome, email, senha, id_usuario_status, id_usuario_cargo, id_origem_detalhe, url_nomeacao)
      values ($1, $2, $3, $4, $5, $6, $7)`;

    return this.insertWithReturn(sql, [nome, email, hashSenha, idUsuarioStatus, idUsuarioCargo, idOrigemDetalhe, urlNomeacao], 'id_usuario', _transaction);

  }

  atualizar(id, nome, email, hashSenha, idUsuarioStatus, idUsuarioCargo, idOrigemDetalhe, urlNomeacao, _transaction) {

    const sql = `
      update usuario set nome = $1, email = $2, senha = $3, id_usuario_status = $4, id_usuario_cargo = $5, id_origem_detalhe = $6, url_nomeacao = $7
      where id_usuario = $8`;

    return this.query(sql, [nome, email, hashSenha, idUsuarioStatus, idUsuarioCargo, idOrigemDetalhe, urlNomeacao, id], _transaction);

  }

  insertPrestadorUnidadeEscolar(idUsuario, idUnidadeEscolar, _transaction) {

    const sql = `
      insert into usuario_prestador_unidade_escolar (id_usuario, id_unidade_escolar) 
      values ($1, $2)`;

    return this.query(sql, [idUsuario, idUnidadeEscolar], _transaction);

  }

  insertGestorPrestadorUnidadeEscolar(idPrestadorServico, idUnidadeEscolar, _transaction) {

    const sql = `
      insert into usuario_prestador_unidade_escolar (id_usuario, id_unidade_escolar) 
      select u.id_usuario, $2
      from usuario u 
      where u.id_usuario_cargo = 4 and u.id_origem_detalhe = $1
      on conflict do nothing`;

    return this.query(sql, [idPrestadorServico, idUnidadeEscolar], _transaction);

  }

  removerPrestadorUnidadeEscolar(idUsuario, _transaction) {

    const sql = `
      delete from usuario_prestador_unidade_escolar 
      where id_usuario = $1`;

    return this.query(sql, [idUsuario], _transaction);

  }

  removerPrestadorUnidadeEscolarSemContrato(_transaction) {

    const sql = `
      with remover as (
        select upue.*
        from usuario_prestador_unidade_escolar upue
        left join contrato_unidade_escolar cue on cue.id_unidade_escolar = upue.id_unidade_escolar
        left join contrato c on c.id_contrato = cue.id_contrato
        join usuario u on u.id_usuario = upue.id_usuario
        join usuario_cargo uc on uc.id_usuario_cargo = u.id_usuario_cargo
        join usuario_origem uo on uo.id_usuario_origem = uc.id_usuario_origem 
        where uo.codigo = 'ps' and cue.id_unidade_escolar is null
      )
      delete from usuario_prestador_unidade_escolar upue
      using remover r
      where upue.id_usuario = r.id_usuario and upue.id_unidade_escolar = r.id_unidade_escolar`;

    return this.query(sql, [], _transaction);

  }

  buscarPrestadorPorUnidadeEscolar(idUnidadeEscolar) {

    const sql = `
      select u.* from usuario u
      join usuario_status us on us.id_usuario_status = u.id_usuario_status
      join usuario_prestador_unidade_escolar upue on upue.id_usuario = u.id_usuario
      join prestador_servico ps on ps.id_prestador_servico = u.id_origem_detalhe
      where ps.flag_ativo and us.flag_pode_logar and upue.id_unidade_escolar = $1`;

    return this.queryFindAll(sql, [idUnidadeEscolar]);

  }

  desativar(id) {

    const sql = `
      update usuario 
      set id_usuario_status = 3 
      where id_usuario = $1`;

    return this.query(sql, [id]);

  }

  atualizarSenhaUsuario(id, senha, _transaction) {

    const sql = `
      update usuario 
      set senha = $2 
      where id_usuario = $1`;

    return this.query(sql, [id, senha], _transaction);

  }

  insertRedefinicaoSenha(idUsuario, token) {

    const sql = `
      insert into usuario_recuperacao (id_usuario, token, data_hora_insercao) 
      values ($1, $2, $3)`;

    return this.query(sql, [idUsuario, token, new Date()]);

  }

  findByTokenRecuperacao(token) {

    const sql = `
      select u.id_usuario as id, u.nome, u.email, ur.id_usuario_recuperacao, ur.data_hora_insercao
      from usuario_recuperacao ur
      join usuario u using (id_usuario)
      where ur.token = $1 and data_hora_recuperacao is null`;

    return this.queryFindOne(sql, [token]);

  }

  setarTokenRecuperado(idUsuarioRecuperacao, _transaction) {

    const sql = `
      update usuario_recuperacao 
      set data_hora_recuperacao = $2 
      where id_usuario_recuperacao = $1`;

    return this.query(sql, [idUsuarioRecuperacao, new Date()], _transaction);

  }

  verificaVinculoContrato(email) {
    const sql = `
      SELECT EXISTS (
        SELECT 1 
        FROM usuario u
        JOIN usuario_status us ON us.id_usuario_status = u.id_usuario_status
        LEFT JOIN usuario_sme_contrato usc ON usc.id_usuario = u.id_usuario
        LEFT JOIN unidade_escolar ue ON ue.id_unidade_escolar = u.id_origem_detalhe
        LEFT JOIN contrato_unidade_escolar cue ON cue.id_unidade_escolar = ue.id_unidade_escolar
        WHERE unaccent(lower(u.email)) = unaccent(lower(trim($1)))
          AND us.flag_pode_logar = true
          AND (usc.id_contrato IS NOT NULL OR cue.id_contrato IS NOT NULL)
      ) AS "possuiVinculo"`;

    return this.queryFindOne(sql, [email]);
  }

  buscarEmailsComVinculoContrato(emails) {
    const sql = `
      SELECT DISTINCT unaccent(lower(trim(u.email))) AS email
      FROM usuario u
      JOIN usuario_status us ON us.id_usuario_status = u.id_usuario_status
      LEFT JOIN usuario_sme_contrato usc ON usc.id_usuario = u.id_usuario
      LEFT JOIN unidade_escolar ue ON ue.id_unidade_escolar = u.id_origem_detalhe
      LEFT JOIN contrato_unidade_escolar cue ON cue.id_unidade_escolar = ue.id_unidade_escolar
      WHERE us.flag_pode_logar = true
        AND (usc.id_contrato IS NOT NULL OR cue.id_contrato IS NOT NULL)
        AND unaccent(lower(trim(u.email))) = ANY($1::text[])`;

    return this.queryFindAll(sql, [emails]);
  }


  buscarEntidadesSemUsuarios(){
    const sql = `SELECT 
          'UE' as tipo,
          ue.id_unidade_escolar,
          ue.codigo as chave, 
          ue.descricao AS nome, 
          'Ativo' AS status_usuario_filtrado,
          COUNT(u.id_usuario) AS quantidade
      FROM unidade_escolar ue
      -- 1. Garante o vínculo com contratos ativos e vigentes na data de hoje
      JOIN contrato_unidade_escolar cue ON cue.id_unidade_escolar = ue.id_unidade_escolar
      JOIN contrato c ON c.id_contrato = cue.id_contrato
      -- 2. Traz os usuários de forma opcional (LEFT JOIN) filtrando apenas os ativos na junção
      LEFT JOIN usuario_prestador_unidade_escolar up ON up.id_unidade_escolar = ue.id_unidade_escolar
      LEFT JOIN usuario u ON u.id_usuario = up.id_usuario AND u.id_usuario_status = 1 
      WHERE ue.id_status_unidade_escolar = 1  -- Unidade Escolar ativa
        AND c.flag_ativo = true               -- Contrato ativo
        AND NOW() BETWEEN cue.data_inicial AND cue.data_final -- Contrato vigente hoje
      GROUP BY 
          tipo,
          ue.id_unidade_escolar,
          ue.codigo, 
          ue.descricao
      HAVING COUNT(u.id_usuario) < 1;`;

    return this.queryFindAll(sql);
  }

  desativarNaoListados(emails, _transaction) {
    const sql = `
      update usuario 
      set id_usuario_status = 3 -- Inativo
      where id_usuario_status = 1 -- Ativo
      and id_usuario_cargo in (select id_usuario_cargo from usuario_cargo where id_usuario_origem in (1, 2, 3))
      and not (unaccent(lower(email)) = any(
          select unaccent(lower(trim(e))) from unnest($1::text[]) e
      ))`;
    return this.query(sql, [emails], _transaction);
  }

  desativarUsuariosUeNaoListados(idsUes, emails, _transaction) {

    const sql = `
      update usuario
      set id_usuario_status = 3 -- Inativo
      where id_usuario_status = 1 -- Ativo
        and id_origem_detalhe = any($1::int[])
        and id_usuario_cargo in (
          select id_usuario_cargo
          from usuario_cargo
          where id_usuario_origem = 3 -- UE
        )
        and not (unaccent(lower(email)) = any(
          select unaccent(lower(trim(e))) from unnest($2::text[]) e
        ))
    `;

    return this.query(sql, [idsUes, emails || []], _transaction);
  }

  buscarUsuariosPrestadoresPorContratoAtivoUE(idUnidadeEscolar) {
    const sql = `
      SELECT DISTINCT u.email
      FROM usuario u
      JOIN usuario_status us ON us.id_usuario_status = u.id_usuario_status
      JOIN usuario_cargo uc ON uc.id_usuario_cargo = u.id_usuario_cargo
      JOIN usuario_origem uo ON uo.id_usuario_origem = uc.id_usuario_origem
      JOIN prestador_servico ps ON ps.id_prestador_servico = u.id_origem_detalhe
      JOIN contrato c ON c.id_prestador_servico = ps.id_prestador_servico
      JOIN contrato_unidade_escolar cue ON cue.id_contrato = c.id_contrato
      WHERE cue.id_unidade_escolar = $1
        AND uo.codigo = 'ps'
        AND us.flag_pode_logar = true
        AND ps.flag_ativo = true
        AND c.flag_ativo = true
        AND now() BETWEEN cue.data_inicial AND cue.data_final`;

    return this.queryFindAll(sql, [idUnidadeEscolar]);
  }

  buscarIdPrestadorPorUnidadeEscolar(idUnidadeEscolar) {
    const sql = `
      SELECT c.id_prestador_servico as id
      FROM contrato c
      JOIN contrato_unidade_escolar cue ON cue.id_contrato = c.id_contrato
      WHERE cue.id_unidade_escolar = $1 
        AND c.flag_ativo = true 
        AND now() BETWEEN cue.data_inicial AND cue.data_final
      LIMIT 1`;
    return this.queryFindOne(sql, [idUnidadeEscolar]);
  }

}

module.exports = UsuarioDao;