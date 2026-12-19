--Boogie Down with Disco Diva
Duel.LoadScript("boogie.lua")
local s,id=GetID()
function s.initial_effect(c)
	--If your opponent controls a Boogie Token: Special Summon this card from your hand
	Boogie.AddSelfSummon(c,id,function(e,tp) return Duel.IsExistingMatchingCard(Boogie.IsToken,tp,0,LOCATION_MZONE,1,nil) end)
	--During the Main Phase (Quick Effect): Fusion, Synchro, Xyz, or Link Summon 1 "Boogie Down" monster, using monsters you control including this card
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_FUSION_SUMMON)
	e2:SetType(EFFECT_TYPE_QUICK_O)
	e2:SetCode(EVENT_FREE_CHAIN)
	e2:SetRange(LOCATION_MZONE)
	e2:SetHintTiming(0,TIMINGS_CHECK_MONSTER|TIMING_MAIN_END)
	e2:SetCountLimit(1,{id,1})
	e2:SetCondition(function() return Duel.IsMainPhase() end)
	e2:SetTarget(s.target)
	e2:SetOperation(s.operation)
	c:RegisterEffect(e2)
end
s.listed_series={SET_BOOGIE_DOWN}
s.listed_names={TOKEN_BOOGIE}
local FUSION,SYNCHRO,XYZ,LINK=1,2,3,4
s.fusparams={fusfilter=function(fc) return fc:IsSetCard(SET_BOOGIE_DOWN) end,matfilter=Fusion.OnFieldMat,gc=Fusion.ForcedHandler}
function s.mats(tp)
	return Duel.GetMatchingGroup(Card.IsFaceup,tp,LOCATION_MZONE,0,nil)
end
function s.exfilter(sc,kind,c,mg)
	if not sc:IsSetCard(SET_BOOGIE_DOWN) then return false end
	if kind==SYNCHRO then return sc:IsType(TYPE_SYNCHRO) and sc:IsSynchroSummonable(c,mg) end
	if kind==XYZ then return sc:IsType(TYPE_XYZ) and sc:IsXyzSummonable(c,mg) end
	if kind==LINK then return sc:IsType(TYPE_LINK) and sc:IsLinkSummonable(c,mg) end
	return false
end
function s.can(e,tp,kind)
	local c=e:GetHandler()
	if kind==FUSION then return Fusion.SummonEffTG(s.fusparams)(e,tp,nil,0,0,nil,0,0,0) end
	return Duel.IsExistingMatchingCard(s.exfilter,tp,LOCATION_EXTRA,0,1,nil,kind,c,s.mats(tp))
end
function s.target(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then
		for kind=FUSION,LINK do if s.can(e,tp,kind) then return true end end
		return false
	end
	local ok={}
	for kind=FUSION,LINK do ok[kind]=s.can(e,tp,kind) end
	local kind=Duel.SelectEffect(tp,{ok[FUSION],aux.Stringid(id,2)},{ok[SYNCHRO],aux.Stringid(id,3)},{ok[XYZ],aux.Stringid(id,4)},{ok[LINK],aux.Stringid(id,5)})
	e:SetLabel(kind)
	if kind==FUSION then Fusion.SummonEffTG(s.fusparams)(e,tp,eg,ep,ev,re,r,rp,1) end
	Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,nil,1,tp,LOCATION_EXTRA)
end
function s.operation(e,tp,eg,ep,ev,re,r,rp)
	local c=e:GetHandler()
	local kind=e:GetLabel()
	if not (c:IsRelateToEffect(e) and c:IsFaceup() and c:IsControler(tp)) then return end
	if kind==FUSION then Fusion.SummonEffOP(s.fusparams)(e,tp,eg,ep,ev,re,r,rp) return end
	local mg=s.mats(tp)
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_SPSUMMON)
	local sc=Duel.SelectMatchingCard(tp,s.exfilter,tp,LOCATION_EXTRA,0,1,1,nil,kind,c,mg):GetFirst()
	if not sc then return end
	if kind==SYNCHRO then Duel.SynchroSummon(tp,sc,c,mg)
	elseif kind==XYZ then Duel.XyzSummon(tp,sc,c,mg)
	else Duel.LinkSummon(tp,sc,c,mg) end
end
