--Agniranga Gaja
Duel.LoadScript("agniranga.lua")
local s,id=GetID()
function s.initial_effect(c)
	Agniranga.AddSelfSummon(c,id,function(e,tp)
		return Duel.IsExistingMatchingCard(aux.FaceupFilter(Card.IsSetCard,SET_AGNIRANGA),tp,0,LOCATION_ONFIELD,1,nil)
	end)
	--Destroy a card in a column adjacent to a Pawn on their field
	local e2=Effect.CreateEffect(c)
	e2:SetDescription(aux.Stringid(id,1))
	e2:SetCategory(CATEGORY_DESTROY)
	e2:SetType(EFFECT_TYPE_SINGLE+EFFECT_TYPE_TRIGGER_O)
	e2:SetProperty(EFFECT_FLAG_DELAY+EFFECT_FLAG_CARD_TARGET)
	e2:SetCountLimit(1,{id,1})
	e2:SetTarget(s.destg)
	e2:SetOperation(s.desop)
	Agniranga.AddSummonTrigger(c,e2)
end
s.listed_series={SET_AGNIRANGA,SET_AGNIRANGA_PAWN}
--Column (0-4) from the point of view of the card's controller; nil for the Field Zone
function s.column(c)
	local seq=c:GetSequence()
	if c:IsLocation(LOCATION_MZONE) then
		if seq==5 then return 1 elseif seq==6 then return 3 end
		return seq
	end
	if c:IsLocation(LOCATION_SZONE) and seq<5 then return seq end
	return nil
end
function s.desfilter(c,tp)
	local col=s.column(c)
	if not col then return false end
	return Duel.IsExistingMatchingCard(function(pc)
		local pcol=s.column(pc)
		return pc:IsFaceup() and pc:IsSetCard(SET_AGNIRANGA_PAWN) and pcol and math.abs(pcol-col)==1
	end,tp,0,LOCATION_ONFIELD,1,c)
end
function s.destg(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
	if chkc then return chkc:IsOnField() and chkc:IsControler(1-tp) and s.desfilter(chkc,tp) end
	if chk==0 then return Duel.IsExistingTarget(s.desfilter,tp,0,LOCATION_ONFIELD,1,nil,tp) end
	Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_DESTROY)
	local g=Duel.SelectTarget(tp,s.desfilter,tp,0,LOCATION_ONFIELD,1,1,nil,tp)
	Duel.SetOperationInfo(0,CATEGORY_DESTROY,g,1,tp,0)
end
function s.desop(e,tp,eg,ep,ev,re,r,rp)
	local tc=Duel.GetFirstTarget()
	if tc:IsRelateToEffect(e) then
		Duel.Destroy(tc,REASON_EFFECT)
	end
end
